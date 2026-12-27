/*
 * QRARG Experts: router and header.
 * Routes: #/ directory, #/p/<slug> profile, #/edit your own profile (start from a CV), #/preview your draft.
 * Anyone signed in can build and edit their own profile here. Admin work (approving members,
 * assigning categories and roles) is done in QRARG Admin, not on this site.
 */
import { esc, icon, loadSession, myProfile, session, signOut } from './core.js';
import { renderDirectory, renderPreview, renderProfile } from './view.js';
import { editorCanLeave, editorHasChanges, renderEditor, resetEditor } from './editor.js';

const app = document.getElementById('app');
let current = location.hash;

function parse() {
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  return { path, params: new URLSearchParams(query || '') };
}

async function route() {
  const { path, params } = parse();
  await loadSession();
  drawAccount().catch(() => {}).finally(settleAccount);
  let m;
  try {
    if ((m = path.match(/^\/p\/([^/]+)$/))) await renderProfile(app, decodeURIComponent(m[1]));
    else if (/^\/edit(\/.*)?$/.test(path)) await renderEditor(app, params.get('s'));
    else if (/^\/preview(\/.*)?$/.test(path)) await renderPreview(app, params.get('s'));
    else await renderDirectory(app, params.get('type'));
  } catch (e) {
    app.innerHTML = `<div class="wrap"><p class="empty">Something went wrong: ${esc(e.message)}</p></div>`;
  }
}

/** Signed out, the page already shows Join Now (index.html), exactly like the main site's menu. */
/** Shows the header account area once sign-in is known, after the same short pause as the main site. */
const SETTLE_MS = Number(window.QRARG_AUTH_SETTLE_MS ?? 500);
function settleAccount() {
  setTimeout(() => document.querySelectorAll('#acct, #macct').forEach((el) => { el.classList.remove('pending'); el.style.visibility = ''; }), SETTLE_MS);
}

async function drawAccount() {
  if (!session.user) return;
  const box = document.getElementById('acct');
  const u = session.user;
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || u.email;
  const initial = esc((u.first_name || u.username || '?').charAt(0).toUpperCase());
  const mine = await myProfile();
  const view = mine ? (mine.is_listed ? `#/p/${encodeURIComponent(mine.slug)}` : '#/preview') : '';
  const wasOpen = document.getElementById('acctMenu')?.classList.contains('open');
  box.innerHTML = `<button type="button" class="acct-btn" id="acctBtn" aria-haspopup="menu" aria-expanded="${wasOpen ? 'true' : 'false'}" aria-label="Account menu"><span class="av">${initial}</span></button>
    <div class="menu${wasOpen ? ' open' : ''}" id="acctMenu" role="menu">
      <div class="who"><b>${esc(name)}</b>${esc(u.email || '')}</div>
      ${view ? `<a href="${view}" role="menuitem">${icon('eye')}My profile</a>` : ''}
      <a href="#/edit" role="menuitem">${icon(mine ? 'edit' : 'plus')}${mine ? 'Edit my profile' : 'Create my profile'}</a>
      <a href="/qrarg/join" role="menuitem">${icon('users')}Membership</a>
      <a href="/qrarg/" role="menuitem">${icon('home')}Main website</a>
      <button type="button" id="signOutBtn" role="menuitem">${icon('logout')}Sign out</button>
    </div>`;
  const mobile = document.getElementById('macct');
  mobile.classList.add('signed');
  mobile.innerHTML = `${view ? `<a href="${view}"><span class="av sm">${initial}</span>My Profile</a>` : ''}
    <a href="#/edit">${icon(mine ? 'edit' : 'plus')}${mine ? 'Edit my profile' : 'Create my profile'}</a>
    <a href="/qrarg/join">${icon('users')}Membership</a>
    <button type="button" id="mSignOut">${icon('logout')}Sign out</button>`;
  const btn = document.getElementById('acctBtn');
  const menu = document.getElementById('acctMenu');
  const close = () => {
    menu.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.onclick = (e) => {
    e.stopPropagation();
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) menu.querySelector('a, button')?.focus();
  };
  menu.onclick = (e) => { if (e.target.closest('a')) close(); };
  menu.onkeydown = (e) => {
    if (e.key === 'Escape') {
      close();
      btn.focus();
    }
  };
  document.getElementById('mSignOut').onclick = () => document.getElementById('signOutBtn').click();
  document.getElementById('signOutBtn').onclick = async () => {
    if (!(await editorCanLeave())) return;
    close();
    await signOut();
    resetEditor();
    // A full reload, so nothing a member could see stays in this tab after signing out.
    history.replaceState(null, '', '#/');
    location.reload();
  };
}
document.addEventListener('click', (e) => {
  const menu = document.getElementById('acctMenu');
  if (menu?.classList.contains('open') && !e.target.closest('.acct')) {
    menu.classList.remove('open');
    document.getElementById('acctBtn')?.setAttribute('aria-expanded', 'false');
  }
});
// A profile was created or published: the menu's links change with it.
document.addEventListener('people:profile-changed', () => drawAccount());
document.addEventListener('people:published', () => drawAccount());

// Unsaved changes in the editor: ask before leaving the section or the page.
window.addEventListener('hashchange', async () => {
  const target = location.hash;
  if (!(await editorCanLeave())) {
    history.replaceState(null, '', current || '#/');
    return;
  }
  current = target;
  route();
});
window.addEventListener('beforeunload', (e) => {
  if (editorHasChanges()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

/* Footer: no social media or email links for now. */
document.getElementById('year').textContent = new Date().getFullYear();

route();
