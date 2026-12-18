/* QRARG People: the admin review queue for new profiles and member publications. */
import { api, ask, clearCache, esc, icon, loadSession, signInUrl, toast, TYPES } from './core.js';

const state = { status: 'pending', kind: 'all' };
const KINDS = {
  profile: { label: 'New profile', icon: 'user', tone: 'red' },
  publication: { label: 'Publication', icon: 'file', tone: 'blue' },
  award: { label: 'Award', icon: 'award', tone: 'amber' },
};
const STATUS = { pending: 'Awaiting review', approved: 'Live', rejected: 'Taken down' };

export async function renderReview(app) {
  const user = await loadSession();
  if (!user || !user.is_superuser) {
    app.innerHTML = `<div class="wrap"><div class="gate"><div class="ic red">${icon('lock')}</div><h1>Admins only</h1><p>The review queue is for QRARG admins.</p><div class="row">${user ? '' : `<a class="btn btn-red" href="${esc(signInUrl('#/review'))}">Sign in</a>`}<a class="btn btn-line" href="#/">Back to People</a></div></div></div>`;
    return;
  }
  document.title = 'Review queue · QRARG Peoples';
  app.innerHTML = `<div class="wrap">
    <div class="hero" style="padding-bottom:20px"><h1>Review <b>queue</b></h1><p>New member profiles and publications that members added. Approve them to make them public, or take them down with a note.</p></div>
    <div class="toolbar" style="margin-bottom:16px">
      <div class="tabs" role="tablist" aria-label="Status">${Object.entries(STATUS).map(([id, label]) => `<button class="tab${state.status === id ? ' on' : ''}" data-st="${id}" role="tab" aria-selected="${state.status === id}">${icon(id === 'pending' ? 'clock' : id === 'approved' ? 'check' : 'x')}${label}</button>`).join('')}</div>
      <div class="tabs">${[['all', 'Everything'], ['profile', 'Profiles'], ['publication', 'Publications'], ['award', 'Awards']].map(([id, label]) => `<button class="tab${state.kind === id ? ' on' : ''}" data-kind="${id}" style="padding:7px 12px;font-size:13px">${label}</button>`).join('')}</div>
    </div>
    <div class="rq" id="rq"><div class="skeleton" style="height:120px"></div></div></div>`;
  app.querySelectorAll('[data-st]').forEach((b) => { b.onclick = () => { state.status = b.dataset.st; renderReview(app); }; });
  app.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { state.kind = b.dataset.kind; renderReview(app); }; });
  await load(app);
}

async function load(app) {
  const box = document.getElementById('rq');
  let items;
  try {
    items = await api(`moderation/?status=${state.status}&include=profiles`);
  } catch (e) {
    box.innerHTML = `<p class="empty">Could not load the queue: ${esc(e.message)}</p>`;
    return;
  }
  items = items.filter((x) => state.kind === 'all' || x.kind === state.kind);
  if (!items.length) {
    box.innerHTML = `<div class="le-empty"><b>Nothing here.</b> ${state.status === 'pending' ? 'There is nothing waiting for review.' : 'No items with this status.'}</div>`;
    return;
  }
  box.innerHTML = items.map((x) => {
    const k = KINDS[x.kind] || KINDS.publication;
    const st = x.approval_status;
    return `<div class="rq-item" data-kind="${esc(x.kind)}" data-id="${esc(x.id)}">
      <div class="ic ${k.tone}">${icon(k.icon)}</div>
      <div class="grow"><div class="kind">${esc(k.label)}${x.kind === 'profile' && TYPES[x.profile_type] ? ` · ${esc(TYPES[x.profile_type].label)}` : ''}</div>
        <h3>${esc(x.title)}</h3>${x.summary ? `<p>${esc(x.summary)}</p>` : ''}
        <p>${x.kind === 'profile' ? 'Created' : 'Added by'} ${x.kind === 'profile' ? '' : x.submitted_by_slug ? `<a href="#/p/${encodeURIComponent(x.submitted_by_slug)}" style="color:var(--red-d)">${esc(x.submitted_by)}</a> ` : `${esc(x.submitted_by || 'a member')} `}on ${esc(new Date(x.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }))}</p>
        ${x.moderation_note ? `<p style="margin-top:4px">Note: “${esc(x.moderation_note)}”</p>` : ''}
        ${st !== 'rejected' ? '<textarea data-note rows="1" maxlength="500" placeholder="Note to the member (optional). They see it if you take this down." aria-label="Note to the member"></textarea>' : ''}</div>
      <div class="acts"><span class="status ${esc(st)}">${icon(st === 'approved' ? 'check' : st === 'pending' ? 'clock' : 'alert')}${esc(STATUS[st] || st)}</span>
        ${x.kind === 'profile' ? `<a class="btn btn-line btn-sm" href="#/p/${encodeURIComponent(x.submitted_by_slug)}">${icon('eye')}View</a><a class="btn btn-text btn-sm" href="#/edit/${encodeURIComponent(x.submitted_by_slug)}">${icon('edit')}Edit</a>` : ''}
        ${st !== 'approved' ? `<button class="btn btn-red btn-sm" data-decide="1">${icon('check')}Approve</button>` : ''}
        ${st !== 'rejected' ? `<button class="btn btn-danger btn-sm" data-decide="0">${icon('x')}Take down</button>` : ''}</div></div>`;
  }).join('');
  box.querySelectorAll('[data-decide]').forEach((b) => {
    b.onclick = async () => {
      const row = b.closest('.rq-item');
      const approved = b.dataset.decide === '1';
      if (!approved && !(await ask('Take this down?', 'It disappears from the public site until it is approved again. The member sees your note.', { ok: 'Take down', danger: true }))) return;
      b.disabled = true;
      try {
        await api(`moderation/${encodeURIComponent(row.dataset.kind)}/${encodeURIComponent(row.dataset.id)}/`, { method: 'POST', body: { approved, note: row.querySelector('[data-note]')?.value || '' } });
        clearCache();
        toast(approved ? 'Approved. It is public now.' : 'Taken down.');
        await load(app);
        document.dispatchEvent(new CustomEvent('people:queue-changed'));
      } catch (e) {
        b.disabled = false;
        toast(e.message, { tone: 'err' });
      }
    };
  });
}
