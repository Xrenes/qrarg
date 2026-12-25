/* QRARG People: router and header. Routes: #/ directory, #/p/<slug> profile. View-only: nothing can be edited here. */
import { esc, icon, loadSession, myProfile, session, signInUrl, signOut } from './core.js';
import { renderDirectory, renderProfile } from './view.js';

const app = document.getElementById('app');

function parse() {
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  return { path, params: new URLSearchParams(query || '') };
}

async function route() {
  const { path, params } = parse();
  await loadSession();
  let m;
  try {
    if ((m = path.match(/^\/p\/([^/]+)$/))) await renderProfile(app, decodeURIComponent(m[1]));
    else await renderDirectory(app, params.get('type'));
  } catch (e) {
    app.innerHTML = `<div class="wrap"><p class="empty">Something went wrong: ${esc(e.message)}</p></div>`;
  }
  drawAccount();
}

async function drawAccount() {
  const box = document.getElementById('acct');
  if (!session.user) {
    box.innerHTML = `<a class="btn btn-red btn-sm" href="${esc(signInUrl(location.hash || '#/'))}">${icon('user')}Sign in</a>`;
    // The demo sign-in button (local mock only) lives on the sign-in page (src/pages/LoginPage.jsx).
    return;
  }
  const u = session.user;
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email;
  const mine = await myProfile();
  box.innerHTML = `<button type="button" class="acct-btn" id="acctBtn" aria-haspopup="menu" aria-expanded="false"><span class="av">${esc((u.first_name?.[0] || u.email[0] || '?').toUpperCase())}</span><span>${esc(u.first_name || 'Account')}</span>${icon('down')}</button>
    <div class="menu" id="acctMenu" role="menu">
      <div class="who"><b>${esc(name)}</b>${esc(u.email)}</div>
      ${mine && !mine.is_unpublished ? `<a href="#/p/${encodeURIComponent(mine.slug)}" role="menuitem">${icon('eye')}My profile</a>` : ''}
      <a href="/qrarg/" role="menuitem">${icon('home')}Main website</a>
      <button type="button" id="signOutBtn" role="menuitem">${icon('logout')}Sign out</button>
    </div>`;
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
  document.getElementById('signOutBtn').onclick = async () => {
    close();
    await signOut();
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
window.addEventListener('hashchange', () => route());

/* Footer: no social media or email links for now. */
document.getElementById('year').textContent = new Date().getFullYear();

route();
