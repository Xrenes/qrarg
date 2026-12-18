/* Shared helpers for QRARG People: icons, data access, sign-in, dates and profile maths. */

export const API = '/research/api';

/* ------------------------------------------------------------------ icons (inline SVG, no emoji) */
export const I = {
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a7 7 0 0 1 14 0v1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  cap: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  brief: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"/>',
  book: '<path d="M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  next: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  factory: '<path d="M2 20V9l6 4V9l6 4V4h8v16z"/><path d="M6 17h.01M10 17h.01M14 17h.01M18 17h.01"/>',
  teach: '<rect x="2" y="3" width="20" height="13" rx="2"/><path d="M8 21h8M12 16v5M7 8h6M7 11h10"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 12 10 5 10-5M2 17l10 5 10-5"/>',
  cert: '<rect x="3" y="4" width="18" height="13" rx="2"/><circle cx="12" cy="17" r="3"/><path d="M10.5 19.5 9 23l3-1.5 3 1.5-1.5-3.5M7 8h10M7 11h6"/>',
  lang: '<path d="M4 5h8M8 3v2M6 5c0 4 3 7 6 8M10 5c0 3-2 6-6 8"/><path d="m13 21 4-10 4 10M14.5 17h5"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>',
  github: '<path d="M9 19c-4 1.5-4-2-6-2.5M15 22v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V22"/>',
  star: '<path d="m12 2 3 6.5 7 .8-5.2 4.8 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7-.8z"/>',
  orcid: '<circle cx="12" cy="12" r="9"/><path d="M9 8v8M9 6.5v.01M12 8h2.5a4 4 0 0 1 0 8H12z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.1a3 3 0 0 1-4.2-4.2M2 2l20 20"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7h-6v7H5a2 2 0 0 1-2-2z"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  quote: '<path d="M3 21c3 0 7-1 7-8V5H3v8h4M14 21c3 0 7-1 7-8V5h-7v8h4"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5"/>',
};
export const icon = (name, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name] || ''}</svg>`;

/* ------------------------------------------------------------------ text safety */
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Only http(s), mailto and same-site paths ("/x", never "//host"). Anything else becomes ''. */
export const safeUrl = (u) => {
  const s = String(u ?? '').trim();
  return /^(https?:\/\/|mailto:)/i.test(s) || /^\/(?![/\\])/.test(s) ? s : '';
};

/* ------------------------------------------------------------------ data */
const csrfToken = () => {
  const m = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : '';
};
function errorText(data, status) {
  if (typeof data?.detail === 'string') return data.detail;
  const lines = Object.entries(data || {}).map(([k, v]) => `${k.replace(/[_.]/g, ' ')}: ${[].concat(v).join(' ')}`);
  return lines.join('\n') || `Something went wrong (${status}).`;
}
/** JSON request to this site. path: "/auth/me/" or "me/" (relative to /research/api/). */
export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    const t = csrfToken();
    if (t) headers['X-CSRFToken'] = t;
  }
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const url = path.startsWith('/') ? path : `${API}/${path}`;
  const r = await fetch(url, { method, headers, body: payload, credentials: 'same-origin' });
  if (r.status === 204) return null;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(errorText(data, r.status));
    e.status = r.status;
    e.fields = data && typeof data === 'object' ? data : {};
    throw e;
  }
  return data;
}
const cache = new Map();
/** Cached GET for public data; clearCache() after any edit. */
export function get(url) {
  if (!cache.has(url)) cache.set(url, api(url).catch((e) => { cache.delete(url); throw e; }));
  return cache.get(url);
}
export const clearCache = () => cache.clear();
export const list = (d) => (Array.isArray(d) ? d : d?.results || []);

/* ------------------------------------------------------------------ session (same sign-in as the main site) */
export const session = { user: null, loaded: false, profile: undefined };
export async function loadSession(force = false) {
  if (session.loaded && !force) return session.user;
  try {
    session.user = (await api('/auth/me/')).user || null;
  } catch {
    session.user = null;
  }
  session.loaded = true;
  return session.user;
}
/** The signed-in member's own profile (owner view), or null. Cached until refreshed. */
export async function myProfile(force = false) {
  if (!session.user) return null;
  if (session.profile !== undefined && !force) return session.profile;
  try {
    session.profile = await api('me/');
  } catch {
    session.profile = null;
  }
  return session.profile;
}
export async function signOut() {
  try {
    await api('/auth/logout/', { method: 'POST' });
  } catch {
    /* already signed out */
  }
  localStorage.removeItem('qrarg-sso');
  clearCache();
  Object.assign(session, { user: null, profile: undefined });
}
/** Where the signed-in user stands with membership: 'approved', 'pending', 'rejected' or null. */
export async function membership() {
  if (!session.user) return null;
  try {
    const a = await api('/api/members/apply/');
    return (a.application || a).status || null;
  } catch {
    return null;
  }
}
export const signInUrl = (hash = '#/edit') => `/qrarg/login?next=${encodeURIComponent(`/qrarg/people/${hash}`)}`;

/* ------------------------------------------------------------------ toasts and dialogs */
export function toast(message, { tone = 'ok', undo, ms = 4200 } = {}) {
  let box = document.getElementById('toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.innerHTML = `${icon(tone === 'err' ? 'alert' : 'check')}<span></span>`;
  el.querySelector('span').textContent = message;
  if (undo) {
    const b = document.createElement('button');
    b.textContent = 'Undo';
    b.onclick = async () => {
      el.remove();
      await undo();
    };
    el.append(b);
  }
  box.append(el);
  // At most three at a time: the oldest go first, ones with an Undo button last.
  const all = [...box.children];
  let over = all.length - 3;
  for (const t of all) if (over > 0 && t !== el && !t.querySelector('button')) { t.remove(); over--; }
  for (const t of all) if (over > 0 && t.isConnected && t !== el) { t.remove(); over--; }
  setTimeout(() => el.remove(), undo ? Math.max(ms, 7000) : ms);
}
/** A small confirm dialog. Resolves true or false. */
export function ask(title, text, { ok = 'OK', cancel = 'Cancel', danger = false } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dlg';
    d.innerHTML = `<div class="in"><h3></h3><p></p></div><div class="bt"><button class="btn btn-line" value="no"></button><button class="btn ${danger ? 'btn-danger' : 'btn-red'}" value="yes"></button></div>`;
    d.querySelector('h3').textContent = title;
    d.querySelector('p').textContent = text;
    const [no, yes] = d.querySelectorAll('button');
    no.textContent = cancel;
    yes.textContent = ok;
    const done = (v) => {
      d.close();
      d.remove();
      resolve(v);
    };
    no.onclick = () => done(false);
    yes.onclick = () => done(true);
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      done(false);
    });
    document.body.append(d);
    d.showModal();
    yes.focus();
  });
}

/* ------------------------------------------------------------------ people */
export const initials = (p) =>
  ((p.first_name?.[0] || p.display_name?.[0] || '?') + (p.last_name?.[0] || '')).toUpperCase();
/** Photo with fallbacks: the API url, then the same file at the site root, then initials. */
export function photo(p, cls) {
  const url = safeUrl(p.image_url || p.image);
  const ini = esc(initials(p));
  if (!url) return `<div class="${cls}" aria-hidden="true">${ini}</div>`;
  const local = '/qrarg/' + decodeURIComponent(url.split('?')[0].split('/').pop());
  return `<img class="${cls}" src="${esc(url)}" alt="${esc(p.display_name || '')}" loading="lazy" data-fallback="${esc(local)}" data-ini="${ini}">`;
}
document.addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;
    if (!img.dataset.t && img.dataset.fallback !== new URL(img.src).pathname) {
      img.dataset.t = '1';
      img.src = img.dataset.fallback;
      return;
    }
    const d = document.createElement('div');
    d.className = img.className;
    d.textContent = img.dataset.ini;
    img.replaceWith(d);
  },
  true,
);

/** Profile types: each highlights what matters for that kind of member. */
export const TYPES = {
  academic: {
    label: 'Academic', plural: 'Academics', icon: 'cap',
    blurb: 'Professors, lecturers, teachers and other faculty members. Teaching, supervision and publications come first.',
    subs: [['professor', 'Professors'], ['lecturer', 'Lecturers'], ['teacher', 'Teachers & teaching faculty'], ['faculty', 'Other faculty']],
    shows: 'Teaching years, subjects and faculty, student supervision, publications',
    sections: ['teaching', 'publications', 'experience', 'education'],
  },
  researcher: {
    label: 'Researcher', plural: 'Researchers', icon: 'target',
    blurb: 'Researchers, scientists, research assistants and PhD or post-doc researchers. Research focus, publications and projects come first.',
    subs: [['researcher', 'Researchers & scientists'], ['phd', 'PhD & post-doc researchers'], ['assistant', 'Research assistants']],
    shows: 'Research focus, publications with scores, projects, experience',
    sections: ['about', 'publications', 'experience', 'education'],
  },
  industry: {
    label: 'Industry expert', plural: 'Industry experts', icon: 'factory',
    blurb: 'Professionals from industry. Work experience, real-world applications and skills come first.',
    shows: 'Industry years, full-time and part-time roles, applications, skills, training',
    sections: ['industry', 'experience', 'skills', 'training'],
  },
};
export const TYPE_IDS = Object.keys(TYPES);
export function typeOf(p) {
  if (TYPES[p.profile_type]) return p.profile_type;
  const d = `${p.designation || ''} ${p.professional_title || ''}`;
  if (p.role === 'industry_researcher') return 'industry';
  if (/research assistant|\bra\b|ph\.?d|post-?doc|researcher|scientist/i.test(d) && !/professor|lecturer/i.test(d)) return 'researcher';
  if (p.is_lead_researcher || /professor|lecturer|faculty/i.test(d) || (p.experience || []).some((e) => /professor|lecturer/i.test(e.position || ''))) return 'academic';
  return 'researcher';
}
/** Group inside a type (e.g. Lecturers inside Academics), read from the position title. */
export function subOf(p, type = typeOf(p)) {
  const d = `${p.designation || ''} ${p.professional_title || ''}`;
  if (type === 'academic') {
    if (/professor/i.test(d)) return 'professor';
    if (/lecturer/i.test(d)) return 'lecturer';
    if (/teacher|teaching|instructor/i.test(d)) return 'teacher';
    return 'faculty';
  }
  if (type === 'researcher') {
    if (/assistant|\bra\b/i.test(d) && !/ph\.?d/i.test(d)) return 'assistant';
    if (/ph\.?d|post-?doc|doctoral/i.test(d)) return 'phd';
    return 'researcher';
  }
  return '';
}
export const ROLE_LABEL = {
  lead: 'Lead researcher', advising_researcher: 'Advising researcher', industry_researcher: 'Industry researcher',
  junior_researcher: 'Junior researcher', member: 'Member',
};
export const roleOf = (p) => (p.is_lead_researcher ? 'lead' : p.role || 'member');

/* ------------------------------------------------------------------ dates and experience */
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ymDate = (ym) => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym || '');
  return m ? new Date(+m[1], +m[2] - 1, 1) : null;
};
function looseDate(s, end) {
  s = String(s || '').trim().toLowerCase();
  if (!s) return null;
  if (/present|current|now|ongoing/.test(s)) return new Date();
  const y = s.match(/(19|20)\d{2}/)?.[0];
  if (!y) return null;
  const mi = MONTHS.findIndex((m) => s.includes(m.slice(0, 3).toLowerCase()));
  return new Date(Number(y), mi >= 0 ? mi : end ? 11 : 0, 1);
}
/** Start and end of a job, from start/end months or the older "October 2020 - Present" text. */
export function rangeOf(e) {
  if (e.start) return { from: ymDate(e.start), to: e.is_current ? new Date() : ymDate(e.end) };
  const [a, b] = String(e.duration || '').split(/\s+(?:-|–|—|to)\s+/i);
  const from = looseDate(a);
  const to = looseDate(b, true) || (from && /present|current/i.test(e.duration || '') ? new Date() : null);
  return { from, to };
}
export function monthsOf(e) {
  const { from, to } = rangeOf(e);
  if (!from || !to || to < from) return 0;
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1;
}
export function fmtMonths(m) {
  if (!m) return '';
  const y = Math.floor(m / 12);
  const r = m % 12;
  return [y ? `${y} yr${y > 1 ? 's' : ''}` : '', r ? `${r} mo` : ''].filter(Boolean).join(' ');
}
export const fmtYm = (ym) => {
  const d = ymDate(ym);
  return d ? `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}` : '';
};
export const employmentType = (e) =>
  e.employment_type ||
  (/part[\s-]?time/i.test(`${e.position} ${e.details}`) ? 'Part-time' : /full[\s-]?time/i.test(`${e.position} ${e.details}`) ? 'Full-time' : '');
export const SECTORS = { academic: 'Academic / teaching', research: 'Research', industry: 'Industry', government: 'Government', ngo: 'NGO / non-profit', other: 'Other' };
export function sectorOf(e) {
  if (e.sector) return e.sector;
  const t = `${e.position || ''}`;
  if (/professor|lecturer|faculty|teach|instructor|tutor/i.test(t)) return 'academic';
  if (/research|post-?doc|scientist|fellow/i.test(t)) return 'research';
  return 'industry';
}
export const isAcademic = (e) => ['academic', 'research'].includes(sectorOf(e));
export const barClass = (e) => ({ academic: 'academic', research: 'research', industry: 'industry' })[sectorOf(e)] || 'other';
const COUNTRIES = /(Bangladesh|Malaysia|India|Pakistan|Nepal|Sri Lanka|Japan|China|Singapore|Thailand|Indonesia|Korea|Saudi Arabia|UAE|United Arab Emirates|Qatar|Turkey|Germany|France|Italy|Netherlands|Sweden|Finland|Norway|UK|United Kingdom|Ireland|USA|United States|Canada|Australia|New Zealand)/i;
export const countryOf = (e) => e.country || String(e.institution || '').match(COUNTRIES)?.[1] || '';
/** Totals for an experience list: all, academic, industry, full-time, part-time and per country (months). */
export function experienceTotals(exp) {
  const t = { total: 0, academic: 0, industry: 0, full: 0, part: 0, countries: {} };
  for (const e of exp || []) {
    const m = monthsOf(e);
    t.total += m;
    if (isAcademic(e)) t.academic += m;
    else t.industry += m;
    const type = employmentType(e);
    if (type === 'Full-time') t.full += m;
    if (type === 'Part-time') t.part += m;
    const c = countryOf(e);
    if (c) t.countries[c] = (t.countries[c] || 0) + m;
  }
  return t;
}
export const DEGREES = { phd: 'PhD', masters: "Master's", bachelors: "Bachelor's", diploma: 'Diploma', certificate: 'Certificate', hsc: 'HSC / A-level', ssc: 'SSC / O-level', other: 'Other' };
export const degreeLabel = (d) => DEGREES[String(d || '').toLowerCase()] || d || '';

/* ------------------------------------------------------------------ skills and languages */
/** "Programming: Python, C++" -> ["Programming", ["Python", "C++"]]; plain entries go to "Other skills". */
export function splitSkills(items) {
  const groups = [];
  const find = (name) => groups.find((g) => g[0] === name) || (groups.push([name, []]), groups[groups.length - 1]);
  for (const s of items || []) {
    const m = String(s).match(/^([^:]{2,40}):\s*(.+)$/);
    if (m) find(m[1].trim())[1].push(...m[2].split(/,\s*/).filter(Boolean));
    else find('Other skills')[1].push(String(s));
  }
  return groups;
}
export const joinSkills = (groups) =>
  groups.flatMap(([g, items]) => (g === 'Other skills' ? items : items.length ? [`${g}: ${items.join(', ')}`] : []));
export const LANG_LEVELS = ['Native', 'Fluent', 'Professional', 'Intermediate', 'Basic'];
const LANG_PCT = { Native: 100, Fluent: 90, Professional: 75, Intermediate: 55, Basic: 30 };
export function parseLanguage(s) {
  const m = String(s).match(/^(.*?)\s*\((.*)\)\s*$/);
  const name = (m ? m[1] : String(s)).trim();
  const raw = m ? m[2].trim() : '';
  const level =
    LANG_LEVELS.find((l) => l.toLowerCase() === raw.toLowerCase()) ||
    (/mother|native/i.test(raw) ? 'Native' : /fluent|advanced|expert/i.test(raw) ? 'Fluent' : /proficient|professional|working/i.test(raw) ? 'Professional' : /good|intermediate|moderate/i.test(raw) ? 'Intermediate' : /basic|beginner|elementary/i.test(raw) ? 'Basic' : raw);
  return { name, level, pct: LANG_PCT[level] || 50 };
}
export const formatLanguage = (l) => (l.level ? `${l.name} (${l.level})` : l.name);

/* ------------------------------------------------------------------ publications */
export const PUB_TYPES = {
  'journal-article': 'Journal article', 'conference-paper': 'Conference paper', 'book-chapter': 'Book chapter', book: 'Book',
  thesis: 'Thesis', preprint: 'Preprint', patent: 'Patent', report: 'Report', other: 'Other',
};
export const typeKey = (t) => (t === 'journal' ? 'journal-article' : PUB_TYPES[t] ? t : 'other');
export function hIndex(cites) {
  const s = [...cites].sort((a, b) => b - a);
  let h = 0;
  while (h < s.length && s[h] > h) h++;
  return h;
}
const norm = (s) => String(s || '').toLowerCase().replace(/^(dr|prof|engr)\.?\s+/, '').replace(/[^a-z\s]/g, '').trim();
/** Is this author name the profile's person? Matches the full name or "initials + last name". */
export function isMe(author, p) {
  const a = norm(author);
  const last = norm(p.last_name);
  const full = norm(`${p.first_name || ''} ${p.last_name || ''}`);
  if (!a) return false;
  if (full && (a === full || a.includes(full))) return true;
  if (!last || !a.split(/\s+/).includes(last.split(/\s+/).pop())) return false;
  const firstInitial = norm(p.first_name)[0];
  return !firstInitial || a.startsWith(firstInitial) || a.split(/\s+/).some((w) => w[0] === firstInitial);
}
/** Single / first / co-author breakdown. */
export function authorship(pubs, p) {
  let single = 0, first = 0, co = 0;
  for (const x of pubs) {
    const a = x.author_names || [];
    if (a.length === 1) single++;
    else if (a.length > 1 && isMe(a[0], p)) first++;
    else if (a.length > 1) co++;
  }
  return { single, first, co };
}

/* ------------------------------------------------------------------ sample profile (made up; shows every section) */
export const SAMPLE = {
  sample: true, id: 'sample', slug: 'sample-profile', role: 'advising_researcher', profile_type: 'academic',
  title: 'Dr', first_name: 'Sample', last_name: 'Researcher', display_name: 'Dr Sample Researcher', full_name: 'Sample Researcher',
  designation: 'Associate Professor, EEE', professional_title: 'Associate Professor, Department of EEE, Example University, Dhaka',
  department: 'Department of Electrical & Electronic Engineering (EEE)', institution: 'Example University', university: 'Example University, Dhaka, Bangladesh',
  location: 'Dhaka, Bangladesh', email: 'sample.researcher@example.com', phone: '', nationality: 'Bangladeshi', status: 'current', created_at: '2023-03-01',
  expertise: 'Robotics, control and AI', image_url: '',
  bio: 'This is a sample profile. Dr Sample Researcher is an Associate Professor with more than 10 years of academic experience, including 1 year and 6 months as a part-time visiting researcher in Malaysia, and 3 years in industry as an automation engineer.\n\nTheir work connects quantum-inspired control with practical robotics, and they supervise BSc and MSc students on projects that are later used in factories and clinics.',
  research_interests: ['Quantum Robotics', 'Control Systems', 'Machine Learning', 'Industrial Automation', 'Human-Robot Interaction'],
  cv_url: '', linkedin_url: 'https://www.linkedin.com/', google_scholar_url: 'https://scholar.google.com/', orcid_id: '0000-0000-0000-0000',
  education: [
    { id: 'e1', degree: 'phd', field_of_study: 'Mechatronics Engineering', institution: 'Example Technical University, Malaysia', location: 'Malaysia', start_year: 2014, end_year: 2017, year: '2014 – 2017', dissertation_title: 'Adaptive Control of a Lower-Limb Rehabilitation Robot', supervisor_name: 'Prof Example Supervisor' },
    { id: 'e2', degree: 'masters', field_of_study: 'Electrical Engineering', institution: 'Example University, Bangladesh', location: 'Bangladesh', start_year: 2011, end_year: 2012, year: '2011 – 2012', cgpa: '3.85 / 4.00' },
    { id: 'e3', degree: 'bachelors', field_of_study: 'Electrical & Electronic Engineering', institution: 'Example University, Bangladesh', location: 'Bangladesh', start_year: 2006, end_year: 2010, year: '2006 – 2010', cgpa: '3.72 / 4.00' },
  ],
  experience: [
    { id: 'x1', position: 'Associate Professor', institution: 'Example University', country: 'Bangladesh', start: '2021-01', is_current: true, employment_type: 'Full-time', sector: 'academic', details: 'Teaches control systems and robotics; leads the robotics lab.' },
    { id: 'x2', position: 'Visiting Researcher', institution: 'Example Technical University', country: 'Malaysia', start: '2019-07', end: '2020-12', employment_type: 'Part-time', sector: 'research', details: 'Collaborative research on rehabilitation robots, remote and on site.' },
    { id: 'x3', position: 'Assistant Professor', institution: 'Example University', country: 'Bangladesh', start: '2017-01', end: '2020-12', employment_type: 'Full-time', sector: 'academic', details: 'Taught undergraduate and postgraduate courses.' },
    { id: 'x4', position: 'Lecturer', institution: 'Example College', country: 'Bangladesh', start: '2013-03', end: '2016-12', employment_type: 'Full-time', sector: 'academic' },
    { id: 'x5', position: 'Automation Engineer', institution: 'Example Industries Ltd.', country: 'Bangladesh', start: '2010-02', end: '2013-01', employment_type: 'Full-time', sector: 'industry', details: 'Designed PLC-based control for textile machines.' },
  ],
  teaching: {
    faculty: 'Faculty of Engineering', since_year: 2013,
    subjects: [
      { id: 's1', title: 'Control Systems', code: 'EEE 401', level: 'Undergraduate', institution: 'Example University', times: 12 },
      { id: 's2', title: 'Robotics & Automation', code: 'EEE 455', level: 'Undergraduate', institution: 'Example University', times: 8 },
      { id: 's3', title: 'Digital Signal Processing', code: 'EEE 311', level: 'Undergraduate', institution: 'Example College', times: 6 },
      { id: 's4', title: 'Machine Learning for Engineers', code: 'EEE 6105', level: 'Postgraduate', institution: 'Example University', times: 4 },
    ],
    supervision: [
      { id: 'v1', level: 'BSc / undergraduate', completed: 24, ongoing: 3 },
      { id: 'v2', level: 'MSc / masters', completed: 6, ongoing: 2 },
      { id: 'v3', level: 'PhD (co-supervisor)', completed: 0, ongoing: 1 },
    ],
    skills: ['Project-based learning', 'Outcome-based education (OBE)', 'Blended teaching', 'Curriculum design'],
    note: 'Supervised 24 BSc thesis groups over 8 semesters and 6 MSc theses; co-supervises 1 PhD student.',
  },
  industry_applications: [
    { id: 'a1', title: 'Smart conveyor fault detection', organization: 'Example Industries Ltd.', role: 'Technical lead', year: '2022', description: 'Vision system now used on 3 production lines; cut downtime by about 20%.' },
    { id: 'a2', title: 'Low-cost knee rehabilitation device', organization: 'Example Hospital', role: 'Principal investigator', year: '2023', description: 'Prototype tested with 15 patients in a pilot study.' },
  ],
  industry_domains: ['Manufacturing', 'Textile', 'Healthcare'],
  skills: ['Programming: Python, C/C++, MATLAB', 'Robotics: ROS 2, Gazebo, MoveIt', 'Machine learning: PyTorch, scikit-learn', 'Hardware: PLC, Arduino, ESP32, PCB design'],
  languages: ['Bengali (Native)', 'English (Fluent)', 'Malay (Basic)'],
  certifications: ['IEEE Senior Member', 'Institution of Engineers Bangladesh (IEB), Member'],
  trainings: [
    { id: 't1', title: 'Deep Learning for Robotics', provider: 'Example Robotics Academy', type: 'Short course', year: '2023', duration: '6 weeks' },
    { id: 't2', title: 'Quantum Computing Basics', provider: 'Example Institute', type: 'Workshop', year: '2022', duration: '3 days' },
    { id: 't3', title: 'Outcome-Based Education', provider: 'Example University', type: 'Training', year: '2021', duration: '5 days' },
  ],
  achievements: [
    { id: 'h1', title: 'Best Paper Award', organization: 'Example International Conference on Robotics', year: '2024', level: 'International', description: 'For work on quantum-inspired path planning.' },
    { id: 'h2', title: 'Research Grant', organization: 'Example Research Council', year: '2022', level: 'National', description: 'Funding for a 2-year rehabilitation robotics project.' },
  ],
  custom_sections: [
    { id: 'c1', title: 'Talks & keynotes', items: [{ id: 'c1a', title: 'Robots that help people walk again', subtitle: 'Keynote, Example Robotics Summit', date: '2024', description: 'A talk on affordable rehabilitation robots.' }] },
    { id: 'c2', title: 'Editorial & reviewer roles', items: [{ id: 'c2a', title: 'Reviewer, Example Journal of Robotics', date: '2020 – present' }] },
  ],
  extra: {
    pubs: [
      { id: 'p1', title: 'Quantum-Inspired Path Planning for Mobile Robots', type: 'journal-article', journal: 'Example Journal of Robotics', year: 2024, volume: '12', issue: '3', pages: '101-118', citations: 14, quartile: 'Q1', impact_factor: 4.2, is_peer_reviewed: true, is_open_access: true, author_names: ['Sample Researcher', 'A Student', 'B Colleague'], doi: '10.0000/example.1' },
      { id: 'p2', title: 'A Note on Fuzzy Control for Low-Cost Rehabilitation Devices', type: 'journal-article', journal: 'Example Engineering Letters', year: 2023, citations: 6, quartile: 'Q2', is_peer_reviewed: true, author_names: ['Sample Researcher'] },
      { id: 'p3', title: 'Vision-Based Fault Detection on Conveyor Belts', type: 'conference-paper', journal: 'Proc. Example Conference on Automation', year: 2023, citations: 9, is_peer_reviewed: true, author_names: ['C Engineer', 'S Researcher'] },
      { id: 'p4', title: 'Reinforcement Learning for Bipedal Balance', type: 'conference-paper', journal: 'Proc. Example Robotics Symposium', year: 2022, citations: 11, author_names: ['Sample Researcher', 'D Student'] },
      { id: 'p5', title: 'Robotics in Healthcare: A Chapter', type: 'book-chapter', publisher: 'Example Publisher', year: 2021, citations: 3, author_names: ['Sample Researcher', 'E Coauthor'] },
      { id: 'p6', title: 'Adaptive Impedance Control of a Knee Exoskeleton', type: 'journal-article', journal: 'Example Journal of Robotics', year: 2019, citations: 22, quartile: 'Q1', impact_factor: 4.2, is_peer_reviewed: true, author_names: ['S Researcher', 'F Supervisor'] },
    ],
    awards: [],
    projects: [{ title: 'Rehabilitation Robotics for Rural Clinics', description: 'A 2-year funded project building a low-cost knee rehabilitation robot.', status: 'ongoing', funding_agency: 'Example Research Council' }],
    supervised: [],
  },
};
