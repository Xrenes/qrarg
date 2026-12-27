/* QRARG Experts: the directory, the profile page and the owner's preview. */
import {
  api, authorship, barClass, clearCache, countryOf, degreeLabel, employmentType, esc, experienceTotals, fmtMonths, fmtYm, get, hIndex,
  icon, isAcademic, isMe, list, loadErrorHtml, loaderHtml, MONTHS, monthsOf, myProfile, parseLanguage, photo, PUB_TYPES, rangeOf, ROLE_LABEL, roleOf, safeUrl,
  sectorOf, SECTORS, session, signInUrl, splitSkills, subOf, toast, typeKey, typeOf, TYPES,
} from './core.js';

const yrs = (m) => (!m ? '' : m < 12 ? `${m} mo` : `${(Math.round((m / 12) * 10) / 10).toString()} yrs`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* =====================================================================
   Directory
   ===================================================================== */
const dir = { type: 'all', sub: '', q: '', area: '', role: '' };
const details = new Map(); // slug -> full profile, filled in the background for richer cards

async function loadPeople() {
  const d = await get('team-dashboard/');
  const people = (d.all_members || []).map((p) => ({ ...p }));
  for (const p of people) {
    p.type = typeOf(p);
    p.roleKey = roleOf(p);
    p.sub = subOf(p, p.type);
  }
  return people;
}

/** The Members tab's join panel: an illustration of the member network, and what joining gives. */
function joinInviteHtml() {
  const nodes = [[60, 50], [150, 30], [240, 70], [95, 130], [200, 150], [290, 140], [40, 170]];
  const lines = [[0, 1], [1, 2], [0, 3], [3, 4], [1, 4], [2, 5], [4, 5], [3, 6]];
  const art = `<svg viewBox="0 0 330 200" aria-hidden="true" class="invite-art">${lines.map(([a, b]) => `<line x1="${nodes[a][0]}" y1="${nodes[a][1]}" x2="${nodes[b][0]}" y2="${nodes[b][1]}"/>`).join('')}${nodes.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === 4 ? 22 : 14}" class="${i === 4 ? 'me' : ''}"/>`).join('')}</svg>`;
  return `<a class="invite" href="/qrarg/join">${art}<div><b>Become a QRARG member</b><span>Choose a plan, get your profile on this page, member discounts on courses and the journal, and work with us on projects and papers.</span><em>Join QRARG${icon('next')}</em></div></a>`;
}

export async function renderDirectory(app, type) {
  if (type && TYPES[type]) dir.type = type; // #/?type=academic, from the main menu
  document.title = 'Experts · QRARG';
  app.innerHTML = `<div class="wrap"><div class="hero"><h1><b>QRARG</b> Experts</h1><p>Academics, researchers, industry experts and members of the Quantum Robotics &amp; Automation Research Group.</p></div>
    <div class="loading-block">${loaderHtml('Loading the experts of QRARG')}</div></div>`;
  let people;
  try {
    people = await loadPeople();
  } catch (e) {
    app.innerHTML = `<div class="wrap"><div class="hero"><h1><b>QRARG</b> Experts</h1></div>${loadErrorHtml('The experts of QRARG', e)}</div>`;
    return;
  }
  const mine = session.user ? await myProfile() : null;
  const real = people.filter((p) => !p.sample);
  const areas = [...new Set(real.flatMap((p) => p.research_interests || []))].sort((a, b) => a.localeCompare(b));
  const count = (id) => (id === 'all' ? people.length : people.filter((p) => p.type === id).length);
  const roles = [...new Set(real.map((p) => p.roleKey))].filter((r) => r !== 'member');

  app.innerHTML = `<div class="wrap">
    <div class="hero"><h1><b>QRARG</b> Experts</h1>
      <p>Academics, researchers, industry experts and members of the Quantum Robotics &amp; Automation Research Group. Open a profile for education, experience, teaching, publications and more.</p>
      <div class="stats-row">
        ${[
          ['users', 'red', real.length, 'Experts'],
          ['cap', 'blue', real.filter((p) => ['academic', 'researcher'].includes(p.type)).length, 'Academics &amp; Researchers'],
          ['factory', 'purple', real.filter((p) => p.type === 'industry').length, 'Industry Experts'],
          ['layers', 'green', areas.length, 'Research Areas'],
        ].map(([ic, tone, n, label]) => `<span class="stat ${tone}"><span class="stat-ic">${icon(ic)}</span><b>${n}</b><small>${label}</small></span>`).join('')}
      </div></div>
    ${mineBar(mine)}
    <div class="toolbar">
      <div class="tabs" role="tablist" aria-label="Profile type">${[...Object.entries(TYPES).map(([id, t]) => [id, t.plural, t.icon]), ['all', 'Everyone', 'users']]
        .filter(([id]) => id === 'all' || id === 'member' || count(id)) // Members always has its tab
        .map(([id, label, ic]) => `<button class="tab${dir.type === id ? ' on' : ''}" data-type="${id}" role="tab" aria-selected="${dir.type === id}">${icon(ic)}${label} <small>${count(id)}</small></button>`)
        .join('')}</div>
      <div class="filters">
        <label class="search">${icon('search')}<input id="q" placeholder="Search by name, position, institution or skill" value="${esc(dir.q)}" aria-label="Search experts"></label>
        <select id="area" aria-label="Research area"><option value="">All research areas</option>${areas.map((a) => `<option${a === dir.area ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <select id="role" aria-label="QRARG role"><option value="">All QRARG roles</option>${roles.map((r) => `<option value="${esc(r)}"${r === dir.role ? ' selected' : ''}>${esc(ROLE_LABEL[r] || r)}</option>`).join('')}</select>
      </div>
      <div class="subs" id="subs" role="group" aria-label="Group"></div>
      <div class="cat-note" id="catNote"></div>
    </div>
    <div class="grid" id="grid"></div></div>`;

  const draw = () => {
    const q = dir.q.trim().toLowerCase();
    const shown = people.filter(
      (p) =>
        (dir.type === 'all' || p.type === dir.type) &&
        (!dir.sub || p.sub === dir.sub) &&
        (!dir.area || (p.research_interests || []).includes(dir.area)) &&
        (!dir.role || p.roleKey === dir.role) &&
        (!q || [p.display_name, p.designation, p.institution, p.university, p.expertise, ...(p.skills || []), ...(p.research_interests || [])].join(' ').toLowerCase().includes(q)),
    );
    const subs = (TYPES[dir.type]?.subs || []).filter(([id]) => people.some((p) => p.type === dir.type && p.sub === id));
    const subBox = document.getElementById('subs');
    subBox.hidden = subs.length < 2;
    subBox.innerHTML = [['', 'All']].concat(subs).map(([id, label]) => `<button class="sub${dir.sub === id ? ' on' : ''}" data-sub="${id}" aria-pressed="${dir.sub === id}">${esc(label)} <small>${id ? people.filter((p) => p.type === dir.type && p.sub === id).length : people.filter((p) => p.type === dir.type).length}</small></button>`).join('');
    subBox.querySelectorAll('[data-sub]').forEach((b) => { b.onclick = () => { dir.sub = b.dataset.sub; draw(); }; });
    document.getElementById('catNote').textContent = dir.type === 'all' ? 'Everyone in QRARG. Pick a type to see what matters for that group.' : TYPES[dir.type].blurb;
    // On the Members tab, a picture panel fills the rest of the row and invites people to join.
    const invite = dir.type === 'member' && !session.user?.is_superuser && !mine?.is_listed ? joinInviteHtml() : '';
    document.getElementById('grid').innerHTML = shown.length ? shown.map(cardHtml).join('') + invite : invite || '<p class="empty">No one matches. Try another search or type.</p>';
  };
  app.querySelectorAll('[data-type]').forEach((b) => {
    b.onclick = () => {
      dir.type = b.dataset.type;
      dir.sub = '';
      app.querySelectorAll('[data-type]').forEach((x) => {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-selected', String(x === b));
      });
      draw();
    };
  });
  document.getElementById('q').oninput = (e) => { dir.q = e.target.value; draw(); };
  document.getElementById('area').onchange = (e) => { dir.area = e.target.value; draw(); };
  document.getElementById('role').onchange = (e) => { dir.role = e.target.value; draw(); };
  draw();

  // Fill in experience, publication counts and the rest for the cards, then redraw once.
  const missing = real.filter((p) => !details.has(p.slug));
  if (missing.length) {
    await Promise.allSettled(missing.map(async (p) => details.set(p.slug, await get(`people/${encodeURIComponent(p.slug)}/`))));
    for (const p of real) if (details.has(p.slug)) Object.assign(p, { ...details.get(p.slug), type: p.type, roleKey: p.roleKey });
    if (document.getElementById('grid')) draw();
  } else {
    for (const p of real) Object.assign(p, { ...details.get(p.slug), type: p.type, roleKey: p.roleKey });
    draw();
  }
}


/**
 * For a signed-in visitor: where their own profile stands, and the next step. A profile its owner
 * made stays private until their membership is approved and a QRARG admin assigns its category.
 */
function mineBar(mine) {
  if (!session.user) return '';
  const bar = (text, buttons) => `<div class="mine-bar"><div class="txt">${text}</div>${buttons}</div>`;
  const edit = (label = 'Edit my profile', cls = 'btn-line') => `<a class="btn ${cls} btn-sm" href="#/edit">${icon('edit')}${label}</a>`;
  if (!mine) {
    return bar(
      '<b>You don’t have a profile yet.</b> Build one in a few minutes: upload your CV and the details are filled in for you. It stays private until QRARG approves your membership.',
      `<a class="btn btn-red btn-sm" href="#/edit">${icon('plus')}Create my profile</a>`,
    );
  }
  if (mine.is_active === false && !mine.is_unpublished) {
    return bar('<b>A QRARG admin has hidden your profile.</b> Contact QRARG if you think this is a mistake.', edit());
  }
  if (mine.needs_membership && mine.membership_status !== 'approved') {
    const step = mine.membership_status === 'pending' ? mine.membership_step : '';
    const text = {
      waiver_review: '<b>Your fee waiver request is being reviewed.</b> Your profile stays private until your membership is approved.',
      awaiting_payment: '<b>Your fee is ready to pay.</b> Pay it on the Join page; your profile goes on this page once QRARG approves your membership.',
      submitted: '<b>QRARG is checking your payment.</b> Your profile goes on this page once your membership is approved.',
      confirmed: '<b>Your payment is confirmed.</b> Your profile goes on this page once a QRARG admin approves your membership.',
      not_required: '<b>Your application is with QRARG.</b> Your profile goes on this page once a QRARG admin approves your membership.',
    }[step];
    if (text) return bar(text, `${edit()}<a class="btn btn-red btn-sm" href="/qrarg/join">${step === 'awaiting_payment' ? 'Pay the fee' : 'See your application'}</a>`);
    if (mine.membership_status === 'rejected') {
      return bar('<b>Your membership application was not approved.</b> Read the note on the Join page, update your profile and apply again.', `${edit()}<a class="btn btn-red btn-sm" href="/qrarg/join">See the note</a>`);
    }
    return bar('<b>Your profile is private.</b> Only you and QRARG admins can see it. Become a member to show it on this page.', `${edit()}<a class="btn btn-red btn-sm" href="/qrarg/join">Become a member</a>`);
  }
  if (!mine.is_listed) {
    if (mine.needs_membership) return bar('<b>Your membership is approved.</b> Your profile goes on this page once a QRARG admin assigns your category.', edit());
    return bar('<b>Your profile is not public yet.</b> Preview it, then publish when you are happy.', `${edit('Keep editing')}<a class="btn btn-red btn-sm" href="#/preview">${icon('eye')}Preview</a>`);
  }
  if (mine.has_draft) {
    return bar('<b>You have changes that are not public yet.</b> Preview them, then publish when you are happy.', `${edit('Keep editing')}<a class="btn btn-red btn-sm" href="#/preview">${icon('eye')}Preview</a>`);
  }
  return bar(
    '<b>Your profile is on this page.</b> Keep it up to date so it shows your latest work.',
    `<a class="btn btn-line btn-sm" href="#/p/${encodeURIComponent(mine.slug)}">${icon('eye')}View</a>${edit('Edit my profile', 'btn-red')}`,
  );
}

/** Why a profile that is not public yet cannot be seen, for its owner (or an admin) looking at it. */
function privateNote(p) {
  if (p.needs_membership && !p.may_publish) {
    return p.is_own
      ? 'Only you and QRARG admins can see this page. It goes on the Experts page once QRARG approves your membership and assigns your category.'
      : 'Only its owner and QRARG admins can see this page. It goes public once their membership is approved and a category is assigned.';
  }
  return p.is_own ? 'Only you and QRARG admins can see this page until you publish it.' : 'Only its owner and QRARG admins can see this page until it is published.';
}

/** Card facts depend on the profile type (meeting: each category shows its relevant qualifications). */
function cardFacts(p) {
  const t = experienceTotals(p.experience);
  const teach = p.teaching || {};
  const supervised = (teach.supervision || []).reduce((s, v) => s + (v.completed || 0), 0) || p.supervised_count || 0;
  const skillsN = splitSkills(p.skills).reduce((s, [, items]) => s + items.length, 0);
  const latestDegree = (p.education || [])[0];
  const f = [];
  const add = (v, label) => v && f.push([v, label]);
  if (p.type === 'academic') {
    add(p.total_publications, 'Publications');
    add(yrs(t.academic), 'Teaching');
    add(supervised, 'Supervised');
    add(p.total_projects, 'Projects');
  } else if (p.type === 'researcher') {
    add(p.total_publications, 'Publications');
    add(p.total_projects, 'Projects');
    add(yrs(t.total), 'Experience');
    add((p.research_interests || []).length, 'Research areas');
  } else if (p.type === 'industry') {
    add(yrs(t.industry), 'In industry');
    add((p.industry_applications || []).length, 'Applications');
    add(skillsN, 'Skills');
    add(yrs(t.total), 'Experience');
  } else if (p.type === 'student') {
    add(latestDegree && degreeLabel(latestDegree.degree), latestDegree?.is_current ? 'Studying' : 'Degree');
    add(skillsN, 'Skills');
    add((p.trainings || []).length, 'Courses');
    add(p.total_projects, 'Projects');
  } else {
    add(yrs(t.total), 'Experience');
    add(skillsN, 'Skills');
    add((p.languages || []).length, 'Languages');
  }
  return f.slice(0, 3);
}

function cardHtml(p) {
  const T = TYPES[p.type];
  const facts = cardFacts(p);
  const lead = p.roleKey === 'lead' || p.roleKey === 'advising_researcher';
  return `<a class="card t-${p.type}" href="#/p/${encodeURIComponent(p.slug)}">
    <div class="card-top"><span class="type-badge">${icon(T.icon)}${esc(T.label)}</span></div>${photo(p, 'avatar')}
    <div class="card-body">
      <h3>${esc(p.display_name)}</h3>
      <div class="role">${esc(p.designation || p.role_display || '')}</div>
      <div class="chips">${lead ? `<span class="chip">${icon('star')}${esc(ROLE_LABEL[p.roleKey])}</span>` : ''}${p.sample ? '<span class="chip violet">Sample</span>' : ''}${(p.research_interests || []).slice(0, lead || p.sample ? 1 : 2).map((t) => `<span class="chip gray">${esc(t.length > 24 ? `${t.slice(0, 23)}…` : t)}</span>`).join('')}</div>
      ${facts.length ? `<div class="facts">${facts.map(([v, l]) => `<div class="fact"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : p.expertise ? `<div class="facts"><div class="fact wide">${icon('target')}${esc(p.expertise)}</div></div>` : ''}
      <span class="more">View profile${icon('next')}</span>
    </div></a>`;
}

/* =====================================================================
   Profile
   ===================================================================== */
// Three ways to read a profile: Summary (what matters most for this type), Full profile, and CV (a printable document).
let viewMode = localStorage.getItem('qrarg-people-view') === 'full' ? 'full' : 'simple'; // meeting: simple first, full details on demand

const SECTION_ORDER = {
  academic: ['overview', 'teaching', 'publications', 'experience', 'education', 'achievements', 'skills', 'training', 'industry', 'projects', 'custom'],
  researcher: ['overview', 'publications', 'projects', 'experience', 'education', 'skills', 'achievements', 'training', 'teaching', 'industry', 'custom'],
  industry: ['overview', 'industry', 'experience', 'skills', 'training', 'achievements', 'education', 'projects', 'publications', 'teaching', 'custom'],
  student: ['overview', 'education', 'skills', 'training', 'projects', 'achievements', 'experience', 'publications', 'teaching', 'industry', 'custom'],
  member: ['overview', 'experience', 'education', 'skills', 'achievements', 'training', 'publications', 'projects', 'teaching', 'industry', 'custom'],
};
/** The order of sections in the printable CV, per profile type. */
const CV_ORDER = {
  academic: ['profile', 'education', 'experience', 'teaching', 'publications', 'projects', 'achievements', 'training', 'memberships', 'industry', 'skills', 'custom'],
  researcher: ['profile', 'education', 'experience', 'publications', 'projects', 'achievements', 'training', 'memberships', 'teaching', 'industry', 'skills', 'custom'],
  industry: ['profile', 'experience', 'industry', 'skills', 'training', 'memberships', 'education', 'achievements', 'projects', 'publications', 'teaching', 'custom'],
  student: ['profile', 'education', 'projects', 'skills', 'training', 'achievements', 'experience', 'publications', 'memberships', 'teaching', 'industry', 'custom'],
  member: ['profile', 'experience', 'education', 'skills', 'achievements', 'training', 'memberships', 'publications', 'projects', 'teaching', 'industry', 'custom'],
};

/** The owner's draft exactly as visitors will see it once it is public, with a bar to publish or go back. */
export async function renderPreview(app, section = null) {
  if (!session.user) {
    location.replace(signInUrl('#/preview'));
    return;
  }
  const edit = `#/edit${section ? `?s=${encodeURIComponent(section)}` : ''}`;
  let own;
  try {
    own = await api('me/');
  } catch {
    location.replace(edit); // no profile yet: the editor explains what to do
    return;
  }
  await renderProfile(app, own.slug, { edit, q: '' });
  const blocked =
    { pending: 'This profile is waiting for a QRARG admin.', rejected: 'A QRARG admin took this profile down.' }[own.approval_status] ||
    (own.is_active === false && !own.is_unpublished ? 'A QRARG admin has hidden this profile.' : '') ||
    (!own.may_publish ? 'This is how visitors will see it once QRARG approves your membership. Until then it is private.' : '');
  const draft = own.is_unpublished || own.has_draft;
  const bar = document.createElement('div');
  bar.className = 'preview-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Preview');
  bar.innerHTML = `<div class="wrap"><div class="txt">${icon('eye')}<div><b>Preview</b><span>${blocked ? esc(blocked) : draft ? 'This is how visitors will see it. It is not public yet.' : 'This is what visitors see now. Everything is published.'}</span></div></div>
    <a class="btn btn-line btn-sm" href="${edit}">${icon('edit')}Keep editing</a>${draft && !blocked ? `<button type="button" class="btn btn-red btn-sm" id="pvPublish">${icon('check')}${own.is_unpublished ? 'Publish profile' : 'Publish changes'}</button>` : ''}</div>`;
  app.prepend(bar);
  const button = document.getElementById('pvPublish');
  if (button) {
    button.onclick = async () => {
      button.disabled = true;
      if (await publishProfile()) location.hash = `#/p/${encodeURIComponent(own.slug)}`;
      else button.disabled = false;
    };
  }
}
/** Makes the owner's draft public. Returns the updated profile, or null after showing why not. */
export async function publishProfile() {
  try {
    const r = await api('me/publish/', { method: 'POST' });
    clearCache();
    details.clear();
    session.profile = r.profile;
    document.dispatchEvent(new CustomEvent('people:published', { detail: r.profile }));
    toast('Published. Everyone can see it now.');
    return r.profile;
  } catch (e) {
    toast(e.message, { tone: 'err' });
    return null;
  }
}

export async function renderProfile(app, slug, draft = null) {
  app.innerHTML = `<div class="wrap"><a class="back" href="#/">${icon('back')}All Experts</a><div class="loading-block">${loaderHtml('Loading the profile')}</div></div>`;
  let p;
  let pubs = [], awards = [], projects = [], supervised = [];
  let preview = false;
  try {
    {
      if (draft) p = await api(`me/?view=public${draft.as ? `&as=${encodeURIComponent(draft.as)}` : ''}`);
      else try {
        p = await get(`people/${encodeURIComponent(slug)}/`);
      } catch (e) {
        // Not public (yet): the owner and admins can still preview it.
        if (e.status !== 404 || !session.user) throw e;
        const mine = await myProfile();
        if (mine?.slug === slug) p = mine;
        // Admins may look at (not edit) a profile that is not public yet, such as one they are reviewing.
        else if (session.user.is_superuser) p = await api(`me/?as=${encodeURIComponent(slug)}`);
        else throw e;
        preview = true;
      }
      const q = draft ? draft.q : preview ? (p.is_own ? '' : `?as=${encodeURIComponent(slug)}`) : '';
      const [a, b, c, d] = await Promise.allSettled([
        preview || draft ? api(`my-publications/${q}`) : get(`publications/?person=${encodeURIComponent(p.id)}&page_size=500`),
        get(`awards/?person=${encodeURIComponent(p.id)}&page_size=500`),
        get(`projects/?person=${encodeURIComponent(p.id)}&page_size=500`),
        get(`people/${encodeURIComponent(p.id)}/supervised_members/`),
      ]);
      pubs = a.status === 'fulfilled' ? list(a.value).filter((x) => !x.hidden && (!draft || (x.approval_status || 'approved') === 'approved')) : [];
      awards = b.status === 'fulfilled' ? list(b.value) : [];
      projects = c.status === 'fulfilled' ? list(c.value) : [];
      supervised = d.status === 'fulfilled' ? list(d.value) : [];
    }
  } catch (e) {
    app.innerHTML = `<div class="wrap"><a class="back" href="#/">${icon('back')}All Experts</a>${
      e?.status === 404 ? '<p class="empty">This profile could not be found.</p>' : loadErrorHtml('This profile', e)
    }</div>`;
    return;
  }
  document.title = `${p.display_name} · QRARG Experts`;
  const type = typeOf(p);
  const T = TYPES[type];
  const mine = session.user ? await myProfile() : null;
  const isOwner = !!mine && mine.id === p.id;
  const canEdit = !draft && isOwner; // only the owner edits a profile here; admins use QRARG Admin
  const here = draft ? location.hash.split('?')[0] : `#/p/${encodeURIComponent(slug)}`;
  const startView = new URLSearchParams(location.hash.split('?')[1] || '').get('view') === 'cv' ? 'cv' : viewMode;

  /* --- derived figures --- */
  const exp = p.experience || [];
  const totals = experienceTotals(exp);
  const teach = p.teaching || {};
  const teachM = exp.filter((e) => sectorOf(e) === 'academic').reduce((s, e) => s + monthsOf(e), 0) ||
    (teach.since_year ? (new Date().getFullYear() - teach.since_year) * 12 : 0);
  const supCompleted = (teach.supervision || []).reduce((s, v) => s + (Number(v.completed) || 0), 0);
  const supOngoing = (teach.supervision || []).reduce((s, v) => s + (Number(v.ongoing) || 0), 0);
  const cites = pubs.map((x) => x.citations || 0);
  const totalCites = cites.reduce((a, b) => a + b, 0);
  const h = hIndex(cites);
  const C = { exp, totals, teach, teachM, supCompleted, supOngoing, totalCites, h, pubs, projects, supervised };

  /* --- sections that have data, in the order that suits this type --- */
  const builders = {
    overview: () => ({ title: 'Overview', icon: 'user', html: overviewHtml(p) }),
    teaching: () => (teachM || teach.subjects?.length || teach.supervision?.length || supervised.length || p.courses_taught?.length || teach.skills?.length)
      && { title: 'Teaching & supervision', icon: 'teach', html: teachingHtml(p, C) },
    publications: () => pubs.length && { title: 'Publications', icon: 'file', count: pubs.length, html: pubsHtml(pubs, p, totalCites, h) },
    experience: () => exp.length && { title: 'Professional experience', icon: 'brief', count: exp.length, html: experienceHtml(exp, totals) },
    education: () => p.education?.length && { title: 'Education', icon: 'cap', count: p.education.length, html: educationHtml(p.education) },
    industry: () => (totals.industry || p.industry_applications?.length || p.industry_domains?.length)
      && { title: 'Industry experience & applications', icon: 'factory', html: industryHtml(p, exp.filter((e) => !isAcademic(e)), totals) },
    skills: () => (p.skills?.length || p.languages?.length) && { title: 'Skills & languages', icon: 'tool', html: skillsHtml(p) },
    training: () => (p.trainings?.length || p.certifications?.length) && { title: 'Short courses, training & memberships', icon: 'cert', count: (p.trainings?.length || 0) + (p.certifications?.length || 0), html: trainingHtml(p) },
    achievements: () => (awards.length || p.achievements?.length) && { title: 'Achievements & awards', icon: 'award', count: awards.length + (p.achievements?.length || 0), html: awardsHtml(awards, p.achievements || []) },
    projects: () => projects.length && { title: 'Projects & grants', icon: 'code', count: projects.length, html: projectsHtml(projects) },
  };
  const S = [];
  for (const id of SECTION_ORDER[type]) {
    if (id === 'custom') {
      for (const cs of p.custom_sections || []) {
        if (cs.items?.length) S.push({ id: `custom-${cs.id}`, title: cs.title, icon: 'grid', count: cs.items.length, html: customHtml(cs) });
      }
      continue;
    }
    const s = builders[id]?.();
    if (s) S.push({ id, ...s });
  }
  // Summary view: the overview plus the three sections that matter most for this type.
  S.forEach((s, i) => { s.key = i <= 3; });

  const links = [
    [p.linkedin_url, 'LinkedIn', 'linkedin'], [p.google_scholar_url, 'Google Scholar', 'star'],
    [p.orcid_id && `https://orcid.org/${p.orcid_id}`, 'ORCID', 'orcid'], [p.researchgate_url, 'ResearchGate', 'book'], [p.scopus_url, 'Scopus', 'chart'],
    [p.github_url, 'GitHub', 'github'], [p.website_url, 'Website', 'globe'], [p.facebook_url, 'Facebook', 'users'], [p.twitter_url, 'X (Twitter)', 'link'],
  ].filter((l) => safeUrl(l[0]));
  const sideLinks = [[p.cv_url, 'Download CV (PDF)', 'file'], ...links].filter((l) => safeUrl(l[0]));
  const status = p.approval_status || 'approved';
  const VIEWS = [['simple', 'Summary'], ['full', 'Full profile'], ['cv', 'CV']];

  app.innerHTML = `<div class="wrap prof t-${type}">
    <div class="prow"><a class="back" href="#/">${icon('back')}All Experts</a>
      <div class="chips">${canEdit ? `<a class="btn btn-red btn-sm" href="#/edit${isOwner ? '' : `/${encodeURIComponent(p.slug)}`}">${icon('edit')}${isOwner ? 'Edit my profile' : 'Edit profile'}</a>` : ''}
        <button class="btn btn-line btn-sm" id="printBtn" title="Print the CV, or save it as a PDF">${icon('print')}Print / PDF</button>${draft ? '' : `<button class="btn btn-line btn-sm" id="copyBtn">${icon('copy')}Copy link</button>`}</div></div>
    ${p.sample ? `<div class="notice">${icon('info')}<div><b>Sample profile.</b> The details are made up. It shows every section we discussed: full-time and part-time jobs, years per country, teaching subjects, supervision by level, industry applications, a publication breakdown, training and custom sections. Real profiles show a section as soon as it has data.</div></div>` : ''}
    ${preview ? `<div class="notice ${status === 'rejected' ? 'red' : ''}">${icon(status === 'rejected' ? 'alert' : 'clock')}<div class="grow"><b>${status === 'rejected' ? 'Taken down.' : 'Not public yet.'}</b> ${status === 'rejected' ? `A QRARG admin took this profile down${p.moderation_note ? `: “${esc(p.moderation_note)}”` : '.'}` : esc(privateNote(p))}</div></div>` : ''}
    <div class="banner">
      ${photo(p, 'photo')}
      <div class="info">
        <div class="chips"><span class="chip solid">${icon(T.icon)}${esc(T.label)}</span>${roleOf(p) !== 'member' || p.sample ? `<span class="chip">${esc(ROLE_LABEL[roleOf(p)] || '')}</span>` : ''}${p.status === 'former' ? '<span class="chip">Former member</span>' : ''}</div>
        <h1>${esc(p.display_name)}</h1>
        <div class="sub">${esc(p.professional_title || p.designation || '')}</div>
        <div class="where">${p.university || p.institution ? `<span>${icon('building')}${esc(p.university || p.institution)}</span>` : ''}${p.location ? `<span>${icon('pin')}${esc(p.location)}</span>` : ''}${p.expertise ? `<span>${icon('target')}${esc(p.expertise)}</span>` : ''}</div>
        <div class="actions">
          ${safeUrl(p.cv_url) ? `<a class="btn btn-white" href="${esc(safeUrl(p.cv_url))}" target="_blank" rel="noopener">${icon('file')}Download CV</a>` : ''}
          ${p.email ? `<a class="btn btn-ghost" href="mailto:${esc(p.email)}">${icon('mail')}Email</a>` : ''}
          ${safeUrl(p.linkedin_url) ? `<a class="btn btn-ghost" href="${esc(safeUrl(p.linkedin_url))}" target="_blank" rel="noopener">${icon('linkedin')}LinkedIn</a>` : ''}
        </div>
      </div>
    </div>
    ${highlightsHtml(type, p, C)}
    <div class="viewbar">
      <div class="seg" role="group" aria-label="Profile view">${VIEWS.map(([v, l]) => `<button type="button" data-view="${v}">${l}</button>`).join('')}</div>
      <span class="hint" id="viewHint"></span>
    </div>
    <div class="layout">
      <aside class="side">
        <div class="panel sidenav">${S.map((s) => `<a href="#/p/${encodeURIComponent(p.slug)}" data-jump="${esc(s.id)}" class="${s.key ? 'key' : ''}">${icon(s.icon)}${esc(s.title)}${s.count ? `<small>${s.count}</small>` : ''}</a>`).join('')}</div>
        ${contactPanel(p, type)}
        ${sideLinks.length ? `<div class="panel"><h4>${icon('link')}Profiles &amp; documents</h4>${sideLinks.map(([u, t, i]) => `<a class="linkbtn" href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${icon(i)}${t}${icon('ext', 'i ext')}</a>`).join('')}</div>` : ''}
        ${canEdit ? completenessPanel(p, type, pubs) : ''}
      </aside>
      <div>${S.map((s) => `<section class="sec${s.key ? ' key' : ''}" id="sec-${esc(s.id)}"><h2><span class="hic">${icon(s.icon)}</span>${esc(s.title)}${s.count ? `<span class="count">${s.count}</span>` : ''}</h2>${s.html}</section>`).join('')}</div>
    </div>
    ${cvDocHtml(p, type, { C, links, pubs, awards, projects })}
  </div>`;

  /* --- views: Summary and Full profile change the page; CV shows the printable document --- */
  const root = app.querySelector('.prof');
  const HINT = {
    simple: `Showing what matters most for ${esc(T.plural.toLowerCase())}. Switch to <b>Full profile</b> for every detail.`,
    full: 'Showing every detail.',
    cv: 'A CV made from this profile. Use <b>Print / PDF</b> to print it or save it as a PDF.',
  };
  const setView = (v) => {
    root.classList.remove('view-simple', 'view-full', 'view-cv');
    root.classList.add(`view-${v}`);
    root.querySelectorAll('[data-view]').forEach((b) => {
      b.classList.toggle('on', b.dataset.view === v);
      b.setAttribute('aria-pressed', String(b.dataset.view === v));
    });
    document.getElementById('viewHint').innerHTML = HINT[v];
    if (v !== 'cv') {
      viewMode = v;
      localStorage.setItem('qrarg-people-view', v);
    }
  };
  setView(startView);
  root.querySelectorAll('[data-view]').forEach((b) => {
    b.onclick = () => {
      setView(b.dataset.view);
      history.replaceState(null, '', `${here}${b.dataset.view === 'cv' ? '?view=cv' : ''}`);
    };
  });
  root.querySelectorAll('[data-jump]').forEach((a) => {
    a.onclick = (e) => {
      e.preventDefault();
      document.getElementById(`sec-${a.dataset.jump}`)?.scrollIntoView({ behavior: 'smooth' });
    };
  });
  // Printing always prints the CV; it is named after the person, so "Save as PDF" suggests a good file name.
  document.getElementById('printBtn').onclick = () => window.print();
  window.onbeforeprint = () => {
    const doc = document.getElementById('cvdoc');
    if (!doc) return;
    doc.dataset.title = document.title;
    document.title = doc.dataset.name;
  };
  window.onafterprint = () => {
    const doc = document.getElementById('cvdoc');
    if (doc?.dataset.title) document.title = doc.dataset.title;
  };
  if (!draft) document.getElementById('copyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('Link copied.');
    } catch {
      toast('Could not copy. Copy the address from the browser bar.', { tone: 'err' });
    }
  };
  const navs = [...root.querySelectorAll('[data-jump]')];
  const obs = new IntersectionObserver(
    (ents) => ents.forEach((en) => { if (en.isIntersecting) navs.forEach((n) => n.classList.toggle('on', n.dataset.jump === en.target.id.slice(4))); }),
    { rootMargin: '-40% 0px -55% 0px' },
  );
  root.querySelectorAll('section.sec').forEach((s) => obs.observe(s));
  wirePubs(pubs, p);
  window.scrollTo(0, 0);
}

/* ---------- highlights: figures worked out from the profile, chosen per type ---------- */
function highlightsHtml(type, p, C) {
  const H = [];
  const add = (v, label, ic) => v && H.push([v, label, ic]);
  const latest = (p.education || [])[0];
  const degree = latest ? [degreeLabel(latest.degree), latest.field_of_study && `in ${latest.field_of_study}`].filter(Boolean).join(' ') : '';
  const pubLabel = `Publications${C.h ? ` · h-index ${C.h}` : ''}`;
  const subjects = C.teach.subjects?.length || 0;
  const countries = Object.keys(C.totals.countries);
  const skillsN = splitSkills(p.skills).reduce((s, [, items]) => s + items.length, 0);
  if (type === 'academic') {
    add(fmtMonths(C.teachM), 'Teaching experience', 'teach');
    add(C.supCompleted || C.supervised.length, `Students supervised${C.supOngoing ? ` · ${C.supOngoing} ongoing` : ''}`, 'users');
    add(C.pubs.length, pubLabel, 'file');
    add(subjects && plural(subjects, 'subject'), C.teach.faculty || 'Subjects taught', 'book');
    add(degree, latest?.institution || '', 'cap');
  } else if (type === 'researcher') {
    add(C.pubs.length, pubLabel, 'file');
    add(C.totalCites && C.totalCites.toLocaleString(), 'Citations', 'chart');
    add(C.projects.length, 'Projects', 'code');
    add(fmtMonths(C.totals.total), 'Experience', 'brief');
    add(degree, latest?.institution || '', 'cap');
  } else if (type === 'industry') {
    add(fmtMonths(C.totals.industry), 'Industry experience', 'factory');
    add((p.industry_applications || []).length, 'Industry applications', 'sparkle');
    add(C.totals.full && fmtMonths(C.totals.full), `Full-time${C.totals.part ? ` · ${fmtMonths(C.totals.part)} part-time` : ''}`, 'brief');
    add(countries.length > 1 && plural(countries.length, 'country', 'countries'), countries.join(', '), 'globe');
    add(skillsN && plural(skillsN, 'skill'), 'Technical skills', 'tool');
  } else if (type === 'student') {
    add(degree, [latest?.institution, latest?.cgpa && `CGPA ${latest.cgpa}`].filter(Boolean).join(' · '), 'cap');
    add(skillsN && plural(skillsN, 'skill'), 'Skills', 'tool');
    add((p.trainings || []).length && plural(p.trainings.length, 'course'), 'Courses & training', 'cert');
    add(C.projects.length, 'Projects', 'code');
  } else {
    add(fmtMonths(C.totals.total), 'Experience', 'brief');
    add(skillsN && plural(skillsN, 'skill'), 'Skills', 'tool');
    add((p.languages || []).length && plural(p.languages.length, 'language'), 'Languages', 'lang');
  }
  if (H.length < 4) add(C.pubs.length && !H.some((x) => x[2] === 'file') && C.pubs.length, pubLabel, 'file');
  if (!H.length) return '<div style="height:18px"></div>';
  return `<div class="highlights">${H.slice(0, 4).map(([v, l, ic]) => `<div class="hl"><div class="ic">${icon(ic)}</div><div><b>${esc(v)}</b><span>${esc(l)}</span></div></div>`).join('')}</div>`;
}

function contactPanel(p, type) {
  const rows = [
    ['mail', 'Email', p.email && `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`],
    ['phone', 'Phone', p.phone && esc(p.phone)],
    ['brief', 'Current position', esc(p.designation || '')],
    ['building', 'Institution / company', esc(p.university || p.institution || '')],
    ['layers', 'Department', esc(p.department || '')],
    ['pin', 'Location', esc(p.location || '')],
    ['flag', 'Nationality', esc(p.nationality || '')],
    ['shield', 'QRARG role', esc(ROLE_LABEL[roleOf(p)] || '')],
    ['user', 'Profile type', esc(TYPES[type].label)],
    ['cal', 'Member since', p.created_at ? String(new Date(p.created_at).getFullYear()) : ''],
  ].filter((r) => r[2]);
  return `<div class="panel"><h4>${icon('info')}Contact &amp; details</h4><div class="contact-list">${rows.map(([ic, k, v]) => `<div>${icon(ic)}<span><small>${k}</small>${v}</span></div>`).join('')}</div></div>`;
}

/** What is still missing, per type. Only shown to the owner and admins. */
export function completeness(p, type, pubsCount) {
  const exp = p.experience || [];
  const checks = [
    ['photo', 'Add a photo', !!(p.image_url || p.image)],
    ['personal', 'Add your current position', !!p.designation],
    ['about', 'Write a short biography', (p.bio || '').length >= 80],
    ['about', 'Add research interests', !!p.research_interests?.length],
    ['education', 'Add your education', !!p.education?.length],
    ['experience', 'Add your experience', !!exp.length],
    ['experience', 'Mark each job full-time or part-time', exp.length > 0 && exp.every((e) => employmentType(e))],
    ['skills', 'Add skills', !!p.skills?.length],
    ['skills', 'Add languages', !!p.languages?.length],
    ['links', 'Add LinkedIn or another profile link', !!(p.linkedin_url || p.google_scholar_url || p.orcid_id || p.website_url)],
    ['photo', 'Upload your CV (PDF)', !!p.cv_url],
  ];
  if (type === 'academic') {
    checks.push(['teaching', 'Add the subjects you teach', !!p.teaching?.subjects?.length]);
    checks.push(['teaching', 'Add how many students you supervised', !!p.teaching?.supervision?.length]);
  }
  if (type === 'academic' || type === 'researcher') checks.push(['publications', 'Add publications', pubsCount > 0]);
  if (type === 'industry') checks.push(['industry', 'Add industry applications or projects', !!p.industry_applications?.length]);
  if (type === 'member' || type === 'industry') checks.push(['training', 'Add courses and training', !!p.trainings?.length]);
  const done = checks.filter((c) => c[2]).length;
  return { checks, pct: Math.round((done / checks.length) * 100) };
}
function completenessPanel(p, type, pubs) {
  const { checks, pct } = completeness(p, type, pubs.length);
  const missing = checks.filter((c) => !c[2]);
  const base = '#/edit';
  return `<div class="panel"><h4>${icon('chart')}Profile completeness</h4><div class="meter"><i style="width:${pct}%"></i></div>
    <p class="miss"><b>${pct}%</b> complete.${missing.length ? ` Next: <a href="${base}?s=${missing[0][0]}" style="color:var(--red-d)">${esc(missing[0][1].toLowerCase())}</a>.` : ' Everything is filled in.'}</p></div>`;
}

/* ---------- CV building blocks, shared by the page and the printable CV ---------- */
const DASH = /\s+(?:-|–|—|to)\s+/i;
/** A date range as two pieces that wrap between the dates, never inside one. */
function when(a, b) {
  let x = String(a ?? '').trim();
  let y = String(b ?? '').trim();
  if (!y && DASH.test(x)) [x, y] = x.split(DASH);
  if (/^(present|current|now|ongoing)$/i.test(y)) y = 'Present';
  if (x && y && x !== y) return `<span>${esc(x)} –</span> <span>${esc(y)}</span>`;
  return esc(x || y);
}
/** One CV entry: dates (or a label) in the left column, the details on the right. Every argument is HTML. */
function ent({ at = '', sub = '', title = '', org = '', meta = '', body = '', cls = '' }) {
  return `<div class="ent${cls ? ` ${cls}` : ''}"><div class="when">${at}${sub ? `<small>${sub}</small>` : ''}</div><div class="what">${title ? `<h3>${title}</h3>` : ''}${org ? `<div class="org">${org}</div>` : ''}${meta ? `<div class="meta">${meta}</div>` : ''}${body}</div></div>`;
}
/** A labelled row, such as a skill group: the label sits where the dates go. */
const row = (label, html, cls = '') => `<div class="ent lbl${cls ? ` ${cls}` : ''}"><div class="when">${esc(label)}</div><div class="what">${html}</div></div>`;
const desc = (s) => (s ? `<p class="desc">${esc(s)}</p>` : '');
const extLink = (url, label) => (safeUrl(url) ? `<a class="lnk" href="${esc(safeUrl(url))}" target="_blank" rel="noopener">${icon('ext')}${label}</a>` : '');
const placeOf = (s) => (s ? `<span>${icon('pin')}${esc(s)}</span>` : '');
const cap = (s) => (s ? String(s)[0].toUpperCase() + String(s).slice(1) : '');

function jobEnt(e, doc = false) {
  const type = employmentType(e);
  const at = e.start ? when(fmtYm(e.start), e.is_current ? 'Present' : fmtYm(e.end)) : when(e.duration);
  const org = [e.institution, e.department].filter(Boolean).join(', ');
  // The city and country, unless the institution's name already says them.
  const where = [e.city, countryOf(e)].filter((x) => x && !org.toLowerCase().includes(String(x).toLowerCase())).join(', ');
  if (doc) {
    return ent({ at, title: esc(e.position), org: esc([org, where].filter(Boolean).join(', ')), meta: type === 'Part-time' ? 'Part-time' : '', body: desc(e.details) });
  }
  const sector = sectorOf(e);
  return ent({
    at, sub: esc(fmtMonths(monthsOf(e))), title: esc(e.position), org: esc(org),
    meta: `<span><i class="dot ${barClass(e)}"></i>${esc(SECTORS[sector] || sector)}</span>${type === 'Part-time' ? '<span class="tag part">Part-time</span>' : type ? `<span>${esc(type)}</span>` : ''}${placeOf(where)}`,
    body: desc(e.details), cls: e.is_current ? 'now' : '',
  });
}

function eduEnt(e, doc = false) {
  const at = e.start_year || e.end_year ? when(e.start_year, e.is_current ? 'Present' : e.end_year) : when(e.year);
  const title = `${esc(degreeLabel(e.degree))}${e.field_of_study ? ` in ${esc(e.field_of_study)}` : ''}`;
  const inst = e.institution || '';
  const loc = e.location && !inst.toLowerCase().includes(String(e.location).toLowerCase()) ? e.location : '';
  const thesis = e.dissertation_title
    ? `<p class="desc">Thesis: <i>${esc(String(e.dissertation_title).replace(/\.$/, ''))}</i>${e.supervisor_name ? `. Supervisor: ${esc(e.supervisor_name)}` : ''}</p>` : '';
  if (doc) {
    return ent({ at, title, org: esc([inst, loc].filter(Boolean).join(', ')), meta: esc([e.cgpa && `CGPA ${e.cgpa}`, e.is_current && 'In progress'].filter(Boolean).join(', ')), body: thesis + desc(e.details) });
  }
  return ent({
    at, title, org: esc(inst),
    meta: `${e.is_current ? '<span class="tag">Studying now</span>' : ''}${e.cgpa ? `<span>CGPA ${esc(e.cgpa)}</span>` : ''}${placeOf(loc)}`,
    body: thesis + desc(e.details),
  });
}

function awardEnt(a, doc = false) {
  const level = a.level ? cap(a.level) : '';
  if (doc) return ent({ at: esc(a.year || ''), title: esc(a.title), org: esc([a.organization, level && `${level.toLowerCase()}`].filter(Boolean).join(', ')), body: desc(a.description) });
  return ent({ at: esc(a.year || ''), title: esc(a.title), org: esc(a.organization || ''), meta: `${level ? `<span>${esc(level)}</span>` : ''}${extLink(a.link, 'Details')}`, body: desc(a.description) });
}

function trainEnt(c, doc = false) {
  const bits = [c.type, c.duration].filter(Boolean);
  return ent({ at: esc(c.year || ''), title: esc(c.title), org: esc(c.provider || ''), meta: doc ? esc(bits.join(', ')) : `${bits.map((b) => `<span>${esc(b)}</span>`).join('')}${extLink(c.link, 'Certificate')}` });
}

const memberEnt = (c) => ent({ at: esc(String(c).match(/\((\d{4})\)\s*$/)?.[1] || ''), title: esc(String(c).replace(/\s*\(\d{4}\)\s*$/, '')), cls: 'plain' });

function projectEnt(x, doc = false) {
  const y0 = String(x.start_date || '').slice(0, 4);
  const y1 = String(x.end_date || '').slice(0, 4);
  const status = x.status ? cap(x.status) : '';
  const at = y0 ? when(y0, y1 || (/ongoing|active/i.test(x.status || '') ? 'Present' : '')) : esc(status);
  const text = String(x.description || '');
  return ent({
    at, title: esc(x.title), org: esc(x.funding_agency || x.funding_source || ''),
    meta: doc ? '' : `${y0 && status ? `<span class="tag">${esc(status)}</span>` : ''}${x.slug ? `<a class="lnk" href="/qrarg/projects/${encodeURIComponent(x.slug)}">${icon('ext')}Open project</a>` : ''}`,
    body: desc(text.length > 260 ? `${text.slice(0, 260)}…` : text),
  });
}

const appEnt = (a, doc = false) => ent({ at: esc(a.year || ''), title: esc(a.title), org: esc([a.organization, a.role].filter(Boolean).join(', ')), meta: doc ? '' : extLink(a.link, 'Learn more'), body: desc(a.description) });
const customEnt = (x, doc = false) => ent({ at: when(x.date), title: esc(x.title), org: esc(x.subtitle || ''), meta: doc ? '' : extLink(x.link, 'Link'), body: desc(x.description) });

const TRAINING_RE = /short course|workshop|training|bootcamp|seminar|course on|summer school/i;
/** Training-like entries saved as memberships by older versions go with the training. */
function trainingsOf(p) {
  const all = p.certifications || [];
  return {
    certs: all.filter((c) => !TRAINING_RE.test(c)),
    trainings: [
      ...(p.trainings || []),
      ...all.filter((c) => TRAINING_RE.test(c)).map((c) => ({ title: String(c).replace(/\s*\(\d{4}\)\s*$/, ''), year: String(c).match(/\((\d{4})\)/)?.[1] || '' })),
    ],
  };
}
/** Awards from the QRARG awards list and the member's own achievements; newest first when both are there. */
function awardsOf(awards, achievements) {
  const all = [
    ...awards.map((a) => ({ title: a.title, organization: a.organization, year: a.year || String(a.date || '').slice(0, 4), level: a.level, description: a.description, link: a.link })),
    ...achievements,
  ];
  return awards.length && achievements.length ? all.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0)) : all;
}
const subjectsOf = (p, t) => (t.subjects?.length ? t.subjects : (p.courses_taught || []).map((c) => ({ title: c.title || c.name || String(c) })));

/* ---------- page sections (cards) ---------- */
function overviewHtml(p) {
  return `${p.bio ? `<p class="prose">${esc(p.bio)}</p>` : '<p class="none">No biography yet.</p>'}
    ${p.research_interests?.length ? `<h3 class="sub" style="margin-top:20px">Research focus</h3><div class="tags">${p.research_interests.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}`;
}

function educationHtml(items) {
  return `<div class="tl">${items.map((e) => `<div class="item"><div class="ic blue">${icon('cap')}</div><div>
    <h3>${esc(degreeLabel(e.degree))}${e.field_of_study ? ` in ${esc(e.field_of_study)}` : ''}</h3>
    <div class="at">${esc(e.institution || '')}</div>
    <div class="meta">${e.year ? `<span>${icon('cal')} ${esc(e.year)}</span>` : ''}${e.is_current ? '<span class="chip blue">Studying now</span>' : ''}${e.cgpa ? `<span class="chip green">CGPA ${esc(e.cgpa)}</span>` : ''}${e.location ? `<span>${icon('pin')} ${esc(e.location)}</span>` : ''}</div>
    ${e.dissertation_title ? `<div class="note"><b>Thesis:</b> ${esc(e.dissertation_title)}${e.supervisor_name ? ` · Supervisor: ${esc(e.supervisor_name)}` : ''}</div>` : ''}
    ${e.details ? `<div class="note">${esc(e.details)}</div>` : ''}</div></div>`).join('')}</div>`;
}

function careerHtml(exp) {
  const rows = exp.map((e) => ({ e, ...rangeOf(e) })).filter((r) => r.from && r.to && r.to >= r.from).sort((a, b) => a.from - b.from);
  if (!rows.length) return '';
  const min = Math.min(...rows.map((r) => r.from.getFullYear()));
  const max = Math.max(new Date().getFullYear() + 1, ...rows.map((r) => r.to.getFullYear() + 1));
  const span = (max - min) * 12;
  const pos = (d) => (((d.getFullYear() - min) * 12 + d.getMonth()) / span) * 100;
  const step = Math.max(1, Math.ceil((max - min) / 6));
  const ticks = [];
  for (let y = min; y <= max; y += step) ticks.push(y);
  const used = new Set(rows.map((r) => barClass(r.e)));
  return `<div class="career"><div class="career-rows" style="--tick:${(100 / (max - min)).toFixed(3)}%">${rows.map(({ e, from, to }) => {
    const left = pos(from);
    const width = Math.max(0.8, pos(new Date(to.getFullYear(), to.getMonth() + 1, 1)) - left);
    const tip = `${e.position} · ${e.institution} · ${fmtMonths(monthsOf(e))}${employmentType(e) ? ` · ${employmentType(e)}` : ''}`;
    return `<div class="career-row"><span class="lbl" title="${esc(tip)}">${esc(e.position)}</span><div class="lane"><div class="bar ${barClass(e)}${employmentType(e) === 'Part-time' ? ' part' : ''}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%" title="${esc(tip)}"></div></div></div>`;
  }).join('')}</div>
    <div class="career-axis"><span></span><div>${ticks.map((y) => `<span>${y}</span>`).join('')}</div></div>
    <div class="legend">${[...used].map((c) => `<span><i class="${c}"></i>${esc({ academic: 'Academic', research: 'Research', industry: 'Industry', other: 'Other' }[c])}</span>`).join('')}${rows.some((r) => employmentType(r.e) === 'Part-time') ? '<span><i class="other" style="background-image:repeating-linear-gradient(135deg,rgba(255,255,255,.6) 0 3px,transparent 3px 6px)"></i>Part-time (striped)</span>' : ''}</div></div>`;
}

function experienceHtml(exp, t) {
  const countries = Object.entries(t.countries).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...countries.map((c) => c[1]));
  return `<div class="split">
      ${t.total ? `<div class="box"><b>${fmtMonths(t.total)}</b><span>Total experience</span></div>` : ''}
      ${t.academic ? `<div class="box"><b>${fmtMonths(t.academic)}</b><span>Academic &amp; research</span></div>` : ''}
      ${t.industry ? `<div class="box"><b>${fmtMonths(t.industry)}</b><span>Industry</span></div>` : ''}
      ${t.full ? `<div class="box"><b>${fmtMonths(t.full)}</b><span>Full-time</span></div>` : ''}
      ${t.part ? `<div class="box"><b>${fmtMonths(t.part)}</b><span>Part-time</span></div>` : ''}
    </div>
    ${careerHtml(exp)}
    ${countries.length ? `<h3 class="sub">Years by country</h3><div class="bars" style="margin-bottom:18px">${countries.map(([c, m]) => `<div class="bar-row"><span>${icon('pin')}${esc(c)}</span><div class="track"><i style="width:${(m / max) * 100}%"></i></div><em>${fmtMonths(m)}</em></div>`).join('')}</div>` : ''}
    <div class="tl">${exp.map((e) => {
      const type = employmentType(e);
      const m = monthsOf(e);
      const sector = sectorOf(e);
      const span = e.start ? `${fmtYm(e.start)} – ${e.is_current ? 'Present' : fmtYm(e.end)}` : e.duration;
      return `<div class="item"><div class="ic ${isAcademic(e) ? 'blue' : 'amber'}">${icon(isAcademic(e) ? 'teach' : 'brief')}</div><div>
      <h3>${esc(e.position)}</h3><div class="at">${esc([e.institution, e.department].filter(Boolean).join(' · '))}</div>
      <div class="meta">${span ? `<span>${icon('cal')} ${esc(span)}</span>` : ''}${m ? `<span class="chip gray">${fmtMonths(m)}</span>` : ''}
        ${type ? `<span class="chip ${type === 'Part-time' ? 'amber' : 'green'}">${esc(type)}</span>` : ''}<span class="chip ${isAcademic(e) ? 'blue' : 'amber'}">${esc(SECTORS[sector] || sector)}</span>${countryOf(e) ? `<span>${icon('pin')} ${esc([e.city, countryOf(e)].filter(Boolean).join(', '))}</span>` : ''}</div>
      ${e.details ? `<div class="note">${esc(e.details)}</div>` : ''}</div></div>`;
    }).join('')}</div>`;
}

function teachingHtml(p, C) {
  const t = C.teach;
  const subjects = subjectsOf(p, t);
  const sup = t.supervision || [];
  const supMax = Math.max(1, ...sup.map((s) => (Number(s.completed) || 0) + (Number(s.ongoing) || 0)));
  return `<div class="split">
      ${C.teachM ? `<div class="box"><b>${fmtMonths(C.teachM)}</b><span>Teaching experience${t.since_year ? ` (since ${esc(t.since_year)})` : ''}</span></div>` : ''}
      ${t.faculty || p.department ? `<div class="box"><b style="font-size:15px;line-height:1.35">${esc(t.faculty || p.department)}</b><span>Faculty / department</span></div>` : ''}
      ${subjects.length ? `<div class="box"><b>${subjects.length}</b><span>Subjects taught</span></div>` : ''}
      ${C.supCompleted ? `<div class="box"><b>${C.supCompleted}</b><span>Students supervised</span></div>` : ''}
      ${C.supOngoing ? `<div class="box"><b>${C.supOngoing}</b><span>Supervising now</span></div>` : ''}
    </div>
    ${subjects.length ? `<h3 class="sub">Subjects taught</h3><div style="overflow-x:auto"><table class="subj"><thead><tr><th>Subject</th><th>Code</th><th>Level</th><th>Where</th><th>Times taught</th></tr></thead><tbody>${subjects.map((s) => `<tr><td><b>${esc(s.title)}</b></td><td>${esc(s.code || '')}</td><td>${esc(s.level || '')}</td><td>${esc(s.institution || '')}</td><td>${s.times ? esc(s.times) : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${sup.length ? `<h3 class="sub">Supervision by level</h3><div class="bars">${sup.map((s) => { const done = Number(s.completed) || 0; const now = Number(s.ongoing) || 0; return `<div class="bar-row"><span>${esc(s.level)}</span><div class="track"><i style="width:${(done / supMax) * 100}%"></i><i class="alt" style="width:${(now / supMax) * 100}%"></i></div><em>${done}${now ? ` + ${now}` : ''}</em></div>`; }).join('')}</div>
      <div class="legend"><span><i style="background:var(--red)"></i>Completed</span><span><i style="background:#fca5a5"></i>Ongoing</span></div>` : ''}
    ${t.skills?.length ? `<h3 class="sub">Teaching skills</h3><div class="tags">${t.skills.map((s) => `<span class="tag plain">${esc(s)}</span>`).join('')}</div>` : ''}
    ${t.note ? `<p class="prose" style="margin-top:14px">${esc(t.note)}</p>` : ''}
    ${C.supervised.length ? `<h3 class="sub">Supervising in QRARG</h3><div class="people-mini">${C.supervised.map((s) => `<a class="pm" href="#/p/${encodeURIComponent(s.slug)}">${photo(s, 'av')}<div><b>${esc(s.display_name)}</b><span>${esc(s.designation || '')}</span></div></a>`).join('')}</div>` : ''}`;
}

function industryHtml(p, jobs, t) {
  const apps = p.industry_applications || [];
  return `<div class="split">
      ${t.industry ? `<div class="box"><b>${fmtMonths(t.industry)}</b><span>Industry experience</span></div>` : ''}
      ${jobs.length ? `<div class="box"><b>${jobs.length}</b><span>Industry roles</span></div>` : ''}
      ${apps.length ? `<div class="box"><b>${apps.length}</b><span>Applications &amp; projects</span></div>` : ''}
    </div>
    ${p.industry_domains?.length ? `<h3 class="sub">Industries</h3><div class="tags" style="margin-bottom:6px">${p.industry_domains.map((d) => `<span class="tag">${esc(d)}</span>`).join('')}</div>` : ''}
    ${apps.length ? `<h3 class="sub">Real-world applications &amp; impact</h3><div class="tl">${apps.map((a) => `<div class="item"><div class="ic amber">${icon('sparkle')}</div><div><h3>${esc(a.title)}</h3>${a.organization || a.role ? `<div class="at">${esc([a.organization, a.role].filter(Boolean).join(' · '))}</div>` : ''}${a.description ? `<div class="note">${esc(a.description)}</div>` : ''}<div class="meta">${a.year ? `<span>${icon('cal')} ${esc(a.year)}</span>` : ''}${safeUrl(a.link) ? `<a class="link" href="${esc(safeUrl(a.link))}" target="_blank" rel="noopener">${icon('ext')}Learn more</a>` : ''}</div></div></div>`).join('')}</div>` : ''}
    ${!apps.length && jobs.length ? `<h3 class="sub">Industry roles</h3><div class="tl">${jobs.map((e) => `<div class="item"><div class="ic amber">${icon('brief')}</div><div><h3>${esc(e.position)}</h3><div class="at">${esc(e.institution || '')}</div>${e.details ? `<div class="note">${esc(e.details)}</div>` : ''}</div></div>`).join('')}</div>` : ''}`;
}

function skillsHtml(p) {
  const groups = splitSkills(p.skills);
  return `${groups.map(([g, items]) => `<div class="skillgrp"><h5>${esc(g)}</h5><div class="tags">${items.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>`).join('')}
    ${p.languages?.length ? `<div class="skillgrp" style="margin-top:18px"><h5>Language proficiency</h5>${p.languages.map((l) => { const x = parseLanguage(l); return `<div class="lang"><span>${esc(x.name)}</span><em>${esc(x.level)}</em><div class="track"><i style="width:${x.pct}%"></i></div></div>`; }).join('')}</div>` : ''}`;
}

function trainingHtml(p) {
  const { trainings, certs } = trainingsOf(p);
  return `${trainings.length ? `<h3 class="sub">Short courses &amp; training</h3><div class="tl" style="margin-bottom:16px">${trainings.map((c) => `<div class="item"><div class="ic violet">${icon('cert')}</div><div><h3 style="font-size:15px">${esc(c.title)}</h3>${c.provider ? `<div class="at">${esc(c.provider)}</div>` : ''}<div class="meta">${c.type ? `<span class="chip violet">${esc(c.type)}</span>` : ''}${c.year ? `<span>${icon('cal')} ${esc(c.year)}</span>` : ''}${c.duration ? `<span>${icon('clock')} ${esc(c.duration)}</span>` : ''}${safeUrl(c.link) ? `<a class="link" href="${esc(safeUrl(c.link))}" target="_blank" rel="noopener">${icon('ext')}Certificate</a>` : ''}</div></div></div>`).join('')}</div>` : ''}
    ${certs.length ? `<h3 class="sub">Certifications &amp; memberships</h3><div class="tl">${certs.map((c) => `<div class="item"><div class="ic blue">${icon('award')}</div><div><h3 style="font-size:15px;font-weight:600">${esc(c)}</h3></div></div>`).join('')}</div>` : ''}`;
}

function awardsHtml(awards, achievements) {
  return `<div class="tl">${awardsOf(awards, achievements).map((a) => `<div class="item"><div class="ic amber">${icon('award')}</div><div><h3>${esc(a.title)}</h3>${a.organization ? `<div class="at">${esc(a.organization)}</div>` : ''}<div class="meta">${a.year ? `<span>${icon('cal')} ${esc(a.year)}</span>` : ''}${a.level ? `<span class="chip amber">${esc(cap(a.level))}</span>` : ''}${safeUrl(a.link) ? `<a class="link" href="${esc(safeUrl(a.link))}" target="_blank" rel="noopener">${icon('ext')}Details</a>` : ''}</div>${a.description ? `<div class="note">${esc(a.description)}</div>` : ''}</div></div>`).join('')}</div>`;
}

function projectsHtml(projects) {
  return `<div class="tl">${projects.map((x) => `<div class="item"><div class="ic red">${icon('code')}</div><div><h3>${esc(x.title)}</h3>${x.description ? `<div class="note">${esc(String(x.description).slice(0, 260))}${String(x.description).length > 260 ? '…' : ''}</div>` : ''}<div class="meta">${x.status ? `<span class="chip ${/complete/i.test(x.status) ? 'green' : 'blue'}">${esc(cap(x.status))}</span>` : ''}${x.funding_agency || x.funding_source ? `<span>${icon('award')} ${esc(x.funding_agency || x.funding_source)}</span>` : ''}${x.slug ? `<a class="link" href="/qrarg/projects/${encodeURIComponent(x.slug)}">${icon('ext')}Open project</a>` : ''}</div></div></div>`).join('')}</div>`;
}

function customHtml(cs) {
  return `<div class="tl">${cs.items.map((x) => `<div class="item"><div class="ic gray">${icon('grid')}</div><div><h3>${esc(x.title)}</h3>${x.subtitle ? `<div class="at">${esc(x.subtitle)}</div>` : ''}<div class="meta">${x.date ? `<span>${icon('cal')} ${esc(x.date)}</span>` : ''}${safeUrl(x.link) ? `<a class="link" href="${esc(safeUrl(x.link))}" target="_blank" rel="noopener">${icon('ext')}Link</a>` : ''}</div>${x.description ? `<div class="note">${esc(x.description)}</div>` : ''}</div></div>`).join('')}</div>`;
}

/* ---------- publications: figures, charts and a filterable list ---------- */
const pagesOf = (s) => String(s).replace(/\s*-+\s*/g, '–');
function venueOf(x) {
  const v = x.journal || x.publisher || '';
  return [v && `<i>${esc(v)}</i>`, x.volume && `vol. ${esc(x.volume)}`, x.issue && `no. ${esc(x.issue)}`, x.pages && `pp. ${esc(pagesOf(x.pages))}`].filter(Boolean).join(', ');
}
const authorsOf = (x, p) => (x.author_names || []).map((a) => (isMe(a, p) ? `<b>${esc(a)}</b>` : esc(a))).join(', ');
/** An IEEE-style reference: the usual style in engineering CVs. */
function citeHtml(x, p) {
  const tail = [venueOf(x), x.year ? esc(x.year) : ''].filter(Boolean).join(', ');
  const t = String(x.title || '').trim().replace(/[.,;:]+$/, '');
  const end = /[?!]$/.test(t) ? '' : tail ? ',' : '.';
  const a = authorsOf(x, p);
  const doi = x.doi && safeUrl(`https://doi.org/${x.doi}`);
  return `${a ? `${a}, ` : ''}“${esc(t)}${end}”${tail ? ` ${tail}.` : ''}${doi ? ` doi: <a href="${esc(doi)}">${esc(x.doi)}</a>` : ''}`;
}

function pubsHtml(pubs, p, totalCites, h) {
  const by = {};
  pubs.forEach((x) => { const k = typeKey(x.type); by[k] = (by[k] || 0) + 1; });
  const { single, first, co } = authorship(pubs, p);
  const i10 = pubs.filter((x) => (x.citations || 0) >= 10).length;
  const quart = ['Q1', 'Q2', 'Q3', 'Q4'].map((q) => [q, pubs.filter((x) => String(x.quartile || '').toUpperCase() === q).length]).filter((x) => x[1]);
  const journals = {};
  pubs.filter((x) => x.journal).forEach((x) => { journals[x.journal] = (journals[x.journal] || 0) + 1; });
  const topJ = Object.entries(journals).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const years = pubs.map((x) => Number(x.year)).filter(Boolean);
  const y0 = Math.min(...years);
  const y1 = Math.max(...years);
  const perYear = [];
  const from = Math.min(y0, y1 - 4); // at least five years, so a single paper does not fill the whole chart
  if (years.length) for (let y = from; y <= y1; y++) perYear.push([y, pubs.filter((x) => Number(x.year) === y).length]);
  const maxY = Math.max(1, ...perYear.map((r) => r[1]));
  const maxT = Math.max(...Object.values(by));
  const pending = pubs.filter((x) => x.approval_status && x.approval_status !== 'approved').length;
  return `${pending ? `<div class="notice">${icon('clock')}<div>${plural(pending, 'publication')} on this preview ${pending === 1 ? 'is' : 'are'} not public yet (waiting for review or taken down).</div></div>` : ''}
    <div class="split">
      <div class="box"><b>${pubs.length}</b><span>Total</span></div>
      <div class="box"><b>${totalCites.toLocaleString()}</b><span>Citations</span></div>
      <div class="box"><b>${h}</b><span>h-index</span></div>
      <div class="box"><b>${i10}</b><span>i10-index</span></div>
      <div class="box"><b>${single}</b><span>Single author</span></div>
      <div class="box"><b>${first}</b><span>First author</span></div>
      <div class="box"><b>${co}</b><span>Co-author</span></div>
      ${quart.length ? `<div class="box"><b>${quart.map((q) => q[1]).join(' / ')}</b><span>${quart.map((q) => q[0]).join(' / ')} journals</span></div>` : ''}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:22px;margin-bottom:18px">
      <div><h3 class="sub">Breakdown by type</h3><div class="bars">${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="bar-row"><span>${esc(PUB_TYPES[k] || k)}</span><div class="track"><i style="width:${(n / maxT) * 100}%"></i></div><em>${n}</em></div>`).join('')}</div></div>
      ${perYear.length ? `<div><h3 class="sub">Publications per year</h3><div class="yearchart">${perYear.map(([y, n]) => `<div style="height:${(n / maxY) * 100}%" data-t="${y}: ${n}"></div>`).join('')}</div><div class="yearlabels"><span>${from}</span><span>${y1}</span></div></div>` : ''}
    </div>
    ${topJ.length ? `<h3 class="sub">Main journals &amp; conferences</h3><div class="tags" style="margin-bottom:18px">${topJ.map(([j, n]) => `<span class="tag plain">${esc(j)} <b style="margin-left:4px;color:var(--red-d)">${n}</b></span>`).join('')}</div>` : ''}
    <div class="pubbar">
      <button class="tab on" data-ptype="all">All</button>${Object.keys(by).map((k) => `<button class="tab" data-ptype="${esc(k)}">${esc(PUB_TYPES[k] || k)}</button>`).join('')}
      <button class="tab" data-ptype="single">Single author</button>
      <label class="search">${icon('search')}<input id="pq" placeholder="Search titles, journals, co-authors" aria-label="Search publications"></label>
      <select id="psort" aria-label="Sort publications"><option value="year">Newest first</option><option value="cites">Most cited</option></select>
    </div>
    <div id="publist"></div>`;
}

function wirePubs(pubs, p) {
  const box = document.getElementById('publist');
  if (!box) return;
  let ptype = 'all';
  let q = '';
  let sort = 'year';
  let shown = 10;
  const draw = () => {
    const ql = q.toLowerCase();
    const items = pubs
      .filter((x) => (ptype === 'all' || (ptype === 'single' ? (x.author_names || []).length === 1 : typeKey(x.type) === ptype)) &&
        (!ql || [x.title, x.journal, ...(x.author_names || [])].join(' ').toLowerCase().includes(ql)))
      .sort((a, b) => (sort === 'cites' ? (b.citations || 0) - (a.citations || 0) : (b.year || 0) - (a.year || 0)));
    box.innerHTML = (items.slice(0, shown).map((x) => {
      const authors = x.author_names || [];
      const link = safeUrl(x.doi ? `https://doi.org/${x.doi}` : '') || safeUrl(x.external_url);
      const st = x.approval_status && x.approval_status !== 'approved' ? `<span class="status ${esc(x.approval_status)}">${icon('clock')}${esc(x.approval_status_display || x.approval_status)}</span>` : '';
      return `<div class="pub"><h4>${esc(x.title)}</h4>
        ${authors.length ? `<div class="authors">${authors.map((a) => (isMe(a, p) ? `<b>${esc(a)}</b>` : esc(a))).join(', ')}</div>` : ''}
        ${x.journal || x.publisher ? `<div class="venue">${esc(x.journal || x.publisher)}${x.volume ? `, vol. ${esc(x.volume)}` : ''}${x.issue ? `(${esc(x.issue)})` : ''}${x.pages ? `, pp. ${esc(x.pages)}` : ''}</div>` : ''}
        <div class="meta">${st}<span class="chip gray">${esc(PUB_TYPES[typeKey(x.type)] || x.type)}</span>${x.year ? `<span class="chip gray">${esc(x.year)}</span>` : ''}
          ${x.citations ? `<span class="chip">${esc(x.citations)} citations</span>` : ''}${authors.length === 1 ? '<span class="chip violet">Single author</span>' : authors.length > 1 && isMe(authors[0], p) ? '<span class="chip violet">First author</span>' : ''}
          ${x.quartile ? `<span class="chip green">${esc(x.quartile)}</span>` : ''}${x.impact_factor ? `<span class="chip blue">IF ${esc(x.impact_factor)}</span>` : ''}
          ${x.is_open_access ? '<span class="chip green">Open access</span>' : ''}${x.is_peer_reviewed ? '<span class="chip gray">Peer reviewed</span>' : ''}
          ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${icon('ext')}${x.doi ? 'DOI' : 'Link'}</a>` : ''}
          ${safeUrl(x.pdf_url) ? `<a href="${esc(safeUrl(x.pdf_url))}" target="_blank" rel="noopener">${icon('file')}PDF</a>` : ''}</div></div>`;
    }).join('') || '<p class="none">No publications match.</p>') +
      (items.length > shown ? `<button class="btn btn-line more-btn" id="pmore">Show more (${items.length - shown} left)</button>` : '');
    document.getElementById('pmore')?.addEventListener('click', () => { shown += 20; draw(); });
  };
  document.querySelectorAll('[data-ptype]').forEach((b) => {
    b.onclick = () => {
      ptype = b.dataset.ptype;
      shown = 10;
      document.querySelectorAll('[data-ptype]').forEach((x) => x.classList.toggle('on', x === b));
      draw();
    };
  });
  document.getElementById('pq').oninput = (e) => { q = e.target.value; shown = 10; draw(); };
  document.getElementById('psort').onchange = (e) => { sort = e.target.value; draw(); };
  draw();
}

/* ---------- the printable CV: one document, built from the same entries ---------- */
const PUB_GROUPS = [
  ['journal-article', 'Journal articles', 'J'], ['conference-paper', 'Conference papers', 'C'], ['book-chapter', 'Book chapters', 'BC'], ['book', 'Books', 'B'],
  ['thesis', 'Theses', 'T'], ['preprint', 'Preprints', 'P'], ['patent', 'Patents', 'PT'], ['report', 'Reports', 'R'], ['other', 'Other publications', 'O'],
];
function docPubs(pubs, p) {
  const sorted = [...pubs].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
  const groups = PUB_GROUPS.map(([k, label, pre]) => [label, pre, sorted.filter((x) => typeKey(x.type) === k)]).filter((g) => g[2].length);
  return groups.map(([label, pre, items]) => `${groups.length > 1 ? `<h3 class="grp">${label}</h3>` : ''}${items.map((x, i) => ent({ at: `[${pre}${i + 1}]`, body: `<p class="cite">${citeHtml(x, p)}</p>`, cls: 'ref' })).join('')}`).join('');
}

/** "12 years 2 months": the CV spells durations out. */
const longMonths = (m) => {
  const y = Math.floor(m / 12);
  const r = m % 12;
  return [y && `${y} year${y > 1 ? 's' : ''}`, r && `${r} month${r > 1 ? 's' : ''}`].filter(Boolean).join(' ');
};
function docTeaching(p, C) {
  const t = C.teach;
  const subjects = subjectsOf(p, t);
  const sup = t.supervision || [];
  const years = C.teachM ? `${longMonths(C.teachM)} of teaching${t.since_year ? ` since ${t.since_year}` : ''}${t.faculty ? `, ${t.faculty}` : ''}` : '';
  const subj = (s) => {
    const about = [s.level && String(s.level).toLowerCase(), s.institution, s.times && `taught ${s.times} times`].filter(Boolean).join(', ');
    return `<li>${s.code ? `${esc(s.code)} ` : ''}${esc(s.title)}${about ? ` (${esc(about)})` : ''}</li>`;
  };
  return [
    years && row('Experience', `<p class="txt">${esc(years)}</p>`),
    subjects.length && row('Subjects', `<ul class="lines">${subjects.map(subj).join('')}</ul>`),
    sup.length && row('Supervision', `<ul class="lines">${sup.map((s) => `<li>${esc(s.level)}: ${Number(s.completed) || 0} completed${Number(s.ongoing) ? `, ${Number(s.ongoing)} ongoing` : ''}</li>`).join('')}</ul>`),
    t.skills?.length && row('Methods', `<p class="txt">${esc(t.skills.join(', '))}</p>`),
    t.note && `<div class="blk"><p class="desc">${esc(t.note)}</p></div>`,
  ].filter(Boolean).join('');
}

/** Short text for a link in the CV: "orcid.org/0000-…", or the site's name when the address is long. */
function shortUrl(u, label) {
  try {
    const x = new URL(u);
    if (x.search || /scholar\.google|researchgate|scopus/i.test(x.hostname)) return label;
    const s = `${x.hostname.replace(/^www\./, '')}${x.pathname}`.replace(/\/$/, '');
    return s.length > 40 ? label : s;
  } catch {
    return label;
  }
}

function cvDocHtml(p, type, D) {
  const { C, links, pubs, projects } = D;
  const pos = p.professional_title || p.designation || '';
  const inst = p.institution || p.university || '';
  const sub = [pos, inst && !pos.toLowerCase().includes(inst.toLowerCase()) && inst].filter(Boolean).join(', ');
  const contact = [
    p.email && `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`,
    p.phone && `<span>${esc(p.phone)}</span>`,
    p.location && `<span>${esc(p.location)}</span>`,
    ...links.map(([u, t]) => `<a href="${esc(safeUrl(u))}">${esc(shortUrl(safeUrl(u), t))}</a>`),
  ].filter(Boolean);
  const { trainings, certs } = trainingsOf(p);
  const awards = awardsOf(D.awards, p.achievements || []);
  const sec = (title, body) => (body ? `<section class="cvd-sec"><h2><span>${esc(title)}</span></h2>${body}</section>` : '');
  const each = (items, fn) => (items || []).map((x) => fn(x, true)).join('');
  const langs = (p.languages || []).map((l) => { const x = parseLanguage(l); return x.level ? `${x.name} (${x.level})` : x.name; });
  const groups = splitSkills(p.skills);
  const only = groups.length === 1 && groups[0][0] === 'Other skills';
  const parts = {
    profile: () => sec('Profile', `${p.bio ? `<div class="blk"><p class="prose">${esc(p.bio)}</p></div>` : ''}${p.research_interests?.length ? row('Research interests', `<p class="txt">${esc(p.research_interests.join(', '))}</p>`) : ''}${p.expertise ? row('Expertise', `<p class="txt">${esc(p.expertise)}</p>`) : ''}`),
    education: () => sec('Education', each(p.education, eduEnt)),
    experience: () => sec(type === 'academic' ? 'Academic and professional experience' : 'Professional experience', each(p.experience, jobEnt)),
    teaching: () => sec('Teaching and supervision', docTeaching(p, C)),
    publications: () => sec('Publications', docPubs(pubs, p)),
    projects: () => sec('Projects and grants', each(projects, projectEnt)),
    achievements: () => sec('Awards and honours', each(awards, awardEnt)),
    training: () => sec('Training and short courses', each(trainings, trainEnt)),
    memberships: () => sec('Memberships and certifications', certs.map(memberEnt).join('')),
    industry: () => sec('Industry applications', `${p.industry_domains?.length ? row('Industries', `<p class="txt">${esc(p.industry_domains.join(', '))}</p>`) : ''}${each(p.industry_applications, appEnt)}`),
    skills: () => sec('Skills and languages', `${groups.map(([g, items]) => row(only ? 'Skills' : g, `<p class="txt">${esc(items.join(', '))}</p>`)).join('')}${langs.length ? row('Languages', `<p class="txt">${esc(langs.join(', '))}</p>`) : ''}`),
    custom: () => (p.custom_sections || []).filter((cs) => cs.items?.length).map((cs) => sec(cs.title, each(cs.items, customEnt))).join(''),
  };
  const updated = p.updated_at ? new Date(p.updated_at) : null;
  const url = !p.sample && (p.approval_status || 'approved') === 'approved' ? `${location.origin}/qrarg/experts/#/p/${encodeURIComponent(p.slug)}` : '';
  return `<article class="cvdoc" id="cvdoc" data-name="${esc(`${p.display_name} CV`)}" aria-label="CV of ${esc(p.display_name)}">
    <header class="cvd-head"><div class="grow"><h1>${esc(p.display_name)}</h1>${sub ? `<p class="pos">${esc(sub)}</p>` : ''}${contact.length ? `<p class="contact">${contact.join('')}</p>` : ''}</div>${safeUrl(p.image_url || p.image) ? photo(p, 'cvd-photo').replace('loading="lazy"', 'loading="eager"') : ''}</header>
    ${CV_ORDER[type].map((k) => parts[k]?.() || '').join('')}
    <footer class="cvd-foot"><span>${url ? `Online profile: <a href="${esc(url)}">${esc(url.replace(/^https?:\/\//, ''))}</a>` : ''}</span>${updated && !Number.isNaN(updated.getTime()) ? `<span>Updated ${MONTHS[updated.getMonth()]} ${updated.getFullYear()}</span>` : ''}</footer>
  </article>`;
}
