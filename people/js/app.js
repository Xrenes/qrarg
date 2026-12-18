/* QRARG People: router and header. Routes: #/ directory, #/p/<slug> profile, #/edit[/<slug>] editor, #/preview[/<slug>] unpublished draft, #/review admin queue. */
import { api, esc, icon, loadSession, myProfile, session, signInUrl, signOut } from './core.js';
import { renderDirectory, renderPreview, renderProfile } from './view.js';
import { editorCanLeave, editorHasChanges, renderEditor, resetEditor } from './editor.js';
import { renderReview } from './review.js';

const app = document.getElementById('app');
let current = location.hash;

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
    else if ((m = path.match(/^\/edit(?:\/([^/]+))?$/))) await renderEditor(app, m[1] ? decodeURIComponent(m[1]) : null, params.get('s'));
    else if ((m = path.match(/^\/preview(?:\/([^/]+))?$/))) await renderPreview(app, m[1] ? decodeURIComponent(m[1]) : null, params.get('s'));
    else if (path === '/review') await renderReview(app);
    else await renderDirectory(app);
  } catch (e) {
    app.innerHTML = `<div class="wrap"><p class="empty">Something went wrong: ${esc(e.message)}</p></div>`;
  }
  drawAccount();
}

async function drawAccount() {
  const box = document.getElementById('acct');
  if (!session.user) {
    box.innerHTML = `<a class="btn btn-red btn-sm" href="${esc(signInUrl(location.hash || '#/'))}">${icon('user')}Sign in</a>`;
    // Local demo only: the mock server answers /auth/demo/, the real backend does not.
    fetch('/auth/demo/', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d?.admin_demo || session.user) return;
      box.insertAdjacentHTML('beforeend', `<a class="demo-admin-link" href="${esc(signInUrl(location.hash || '#/').replace('/qrarg/login?', '/qrarg/login?demo=admin&'))}" title="Sign in as the demo admin to try editing">Sign in as admin (demo)</a>`);
    }).catch(() => {});
    return;
  }
  const u = session.user;
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email;
  const mine = await myProfile();
  let pending = 0;
  if (u.is_superuser) {
    try {
      pending = (await api('moderation/?status=pending&include=profiles')).length;
    } catch {
      pending = 0;
    }
  }
  box.innerHTML = `<button type="button" class="acct-btn" id="acctBtn" aria-haspopup="menu" aria-expanded="false"><span class="av">${esc((u.first_name?.[0] || u.email[0] || '?').toUpperCase())}</span><span>${esc(u.first_name || 'Account')}</span>${pending ? `<span class="chip" style="padding:2px 7px">${pending}</span>` : ''}${icon('down')}</button>
    <div class="menu" id="acctMenu" role="menu">
      <div class="who"><b>${esc(name)}</b>${esc(u.email)}</div>
      ${mine ? `<a href="${mine.is_unpublished ? '#/preview' : `#/p/${encodeURIComponent(mine.slug)}`}" role="menuitem">${icon('eye')}My profile</a>` : ''}
      ${mine || u.is_superuser ? `<a href="#/edit" role="menuitem">${icon(mine ? 'edit' : 'plus')}${mine ? 'Edit my profile' : 'Create my profile'}</a>` : `<a href="/qrarg/join" role="menuitem">${icon('plus')}Membership</a>`}
      ${u.is_superuser ? `<a href="#/review" role="menuitem">${icon('shield')}Review queue${pending ? `<span class="badge">${pending}</span>` : ''}</a>` : ''}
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
document.addEventListener('people:queue-changed', () => drawAccount());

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
