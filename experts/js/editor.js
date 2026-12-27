/*
 * QRARG Experts: the profile editor. Anyone signed in builds and edits their own profile here,
 * starting from their CV if they like. A profile its owner made stays private (owner and admins
 * only) until QRARG approves the owner's membership and an admin assigns its category; the category
 * the owner picks is a suggestion until then. Admin work is done in QRARG Admin.
 */
import {
  api, ask, authorship, clearCache, countryOf, DEGREES, employmentType, esc, experienceTotals, fmtMonths, fmtYm, formatLanguage,
  get, icon, isAcademic, joinSkills, LANG_LEVELS, loaderHtml, loadSession, MONTHS, monthsOf, parseLanguage, photo, PUB_TYPES, rangeOf,
  safeUrl, SECTORS, sectorOf, session, signInUrl, splitSkills, toast, typeKey, typeOf, TYPE_IDS, TYPES,
} from './core.js';
import { completeness, publishProfile } from './view.js';

let E = null; // { key, as, user, p, pubs, section, dirty:Set, areas }
const qs = () => (E?.as ? `?as=${encodeURIComponent(E.as)}` : '');
const secHref = (id) => `#/edit${E?.as ? `/${encodeURIComponent(E.as)}` : ''}?s=${id}`;
const short = (s, n = 60) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
const ym = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '');

/* ------------------------------------------------------------------ suggestions */
const SUGGEST = {
  interests: ['Quantum Robotics', 'Quantum Computing', 'Artificial Intelligence', 'Machine Learning', 'Deep Learning', 'Computer Vision', 'Control Systems', 'Rehabilitation Robotics', 'Human-Robot Interaction', 'Industrial Automation', 'Internet of Things', 'Embedded Systems', 'Natural Language Processing', 'Autonomous Vehicles', 'Medical Robotics', 'Signal Processing'],
  teachingSkills: ['Outcome-based education (OBE)', 'Project-based learning', 'Curriculum design', 'Blended and online teaching', 'Lab instruction', 'Assessment design', 'Mentoring', 'Flipped classroom'],
  domains: ['Manufacturing', 'Textile & garments', 'Healthcare', 'Energy', 'Telecom', 'Automotive', 'Agriculture', 'Logistics', 'Electronics', 'Software & IT', 'Construction', 'Pharmaceuticals', 'Finance'],
  skillGroups: ['Programming', 'Robotics', 'Machine learning', 'Hardware & electronics', 'Tools & software', 'Research methods', 'Soft skills'],
  skills: ['Python', 'C/C++', 'MATLAB', 'Simulink', 'ROS 2', 'Gazebo', 'PyTorch', 'TensorFlow', 'OpenCV', 'Qiskit', 'Arduino', 'ESP32', 'PLC', 'SolidWorks', 'Git', 'Linux', 'LaTeX', 'Project management', 'Technical writing'],
  languages: ['Bengali', 'English', 'Hindi', 'Urdu', 'Arabic', 'Malay', 'Chinese', 'Japanese', 'Korean', 'German', 'French', 'Spanish'],
  titles: ['Dr', 'Prof', 'Assoc Prof', 'Engr', 'Mr', 'Ms', 'Mrs'],
  countries: ['Bangladesh', 'Malaysia', 'India', 'Japan', 'China', 'Singapore', 'South Korea', 'Saudi Arabia', 'United Arab Emirates', 'United Kingdom', 'United States', 'Canada', 'Australia', 'Germany'],
  customSections: ['Patents', 'Talks & keynotes', 'Editorial & reviewer roles', 'Professional memberships', 'Media coverage', 'Grants & funding', 'Volunteering', 'Consultancy'],
};
const EMPLOYMENT = ['Full-time', 'Part-time', 'Contract', 'Visiting', 'Adjunct', 'Internship', 'Consultant', 'Volunteer'];
const choose = (pairs) => [['', 'Choose…'], ...pairs];

/* ------------------------------------------------------------------ form fields */
let fieldSeq = 0;
const F = (name, label, type = 'text', o = {}) => ({ name, label, type, ...o });
const chip = (v) => `<span class="tg" data-v="${esc(v)}">${esc(v)}<button type="button" aria-label="Remove ${esc(v)}">${icon('x')}</button></span>`;

function fieldHtml(f, value) {
  const id = `f${++fieldSeq}-${f.name}`;
  const v = value ?? '';
  const attrs = `class="fld${f.full ? ' full' : ''}" data-f="${esc(f.name)}"${f.offWhen ? ` data-off-when="${esc(f.offWhen)}"` : ''}`;
  const help = f.help ? `<div class="help" id="${id}-h">${esc(f.help)}</div>` : '';
  const described = f.help ? ` aria-describedby="${id}-h"` : '';
  if (f.type === 'check') {
    return `<div ${attrs}><label class="check"><input type="checkbox" id="${id}" name="${esc(f.name)}"${v ? ' checked' : ''}${described}>${esc(f.label)}</label>${help}</div>`;
  }
  const label = `<label for="${id}">${esc(f.label)}${f.required ? ' <span class="req" aria-hidden="true">*</span>' : f.optional ? ' <span class="opt">(optional)</span>' : ''}</label>`;
  const common = `id="${id}" name="${esc(f.name)}"${f.required ? ' aria-required="true"' : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${described}`;
  let input;
  if (f.type === 'textarea' || f.type === 'lines') {
    const text = f.type === 'lines' ? (Array.isArray(v) ? v.join('\n') : v) : v;
    input = `<textarea ${common} rows="${f.rows || 4}"${f.max ? ` maxlength="${f.max}"` : ''}>${esc(text)}</textarea>${f.max && f.type === 'textarea' ? `<div class="count" data-count="${id}">${String(text).length} / ${f.max}</div>` : ''}`;
  } else if (f.type === 'select') {
    input = `<select ${common}>${f.options.map(([val, lab]) => `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
  } else if (f.type === 'tags') {
    const vals = Array.isArray(v) ? v : [];
    input = `<div class="tagin" data-max="${f.maxItems || 30}">${vals.map(chip).join('')}<input type="text" id="${id}" placeholder="${esc(f.placeholder || 'Type and press Enter')}" maxlength="${f.itemMax || 80}"${described}></div>
      ${f.suggestions?.length ? `<div class="sugg">${f.suggestions.filter((s) => !vals.includes(s)).slice(0, 10).map((s) => `<button type="button" data-sugg="${esc(s)}">${icon('plus')}${esc(s)}</button>`).join('')}</div>` : ''}`;
  } else {
    const t = { number: 'number', month: 'month', url: 'url', email: 'email', tel: 'tel' }[f.type] || 'text';
    const dl = f.suggestions?.length ? `${id}-dl` : '';
    input = `<input type="${t}" ${common} value="${esc(v)}"${f.max ? ` maxlength="${f.max}"` : ''}${f.min != null ? ` min="${f.min}"` : ''}${f.maxv != null ? ` max="${f.maxv}"` : ''}${f.step ? ` step="${f.step}"` : ''}${dl ? ` list="${dl}"` : ''}${f.type === 'url' ? ' spellcheck="false"' : ''}${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}>${dl ? `<datalist id="${dl}">${f.suggestions.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>` : ''}`;
  }
  return `<div ${attrs}>${label}${input}${help}</div>`;
}

function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const div = form.querySelector(`.fld[data-f="${CSS.escape(f.name)}"]`);
    if (!div) continue;
    if (f.type === 'tags') {
      const vals = [...div.querySelectorAll('.tg')].map((t) => t.dataset.v);
      const pending = div.querySelector('.tagin input')?.value.trim();
      if (pending && !vals.some((x) => x.toLowerCase() === pending.toLowerCase())) vals.push(pending);
      out[f.name] = vals;
    } else if (f.type === 'check') out[f.name] = div.querySelector('input').checked;
    else {
      const el = div.querySelector('input, select, textarea');
      let v = el.disabled ? '' : el.value.trim();
      if (f.type === 'number') v = v === '' ? null : Number(v);
      if (f.type === 'lines') v = v.split('\n').map((s) => s.trim()).filter(Boolean);
      out[f.name] = v;
    }
  }
  return out;
}

function validate(fields, v) {
  const errs = {};
  for (const f of fields) {
    const x = v[f.name];
    const blank = x == null || x === '' || (Array.isArray(x) && !x.length);
    if (f.required && blank) {
      errs[f.name] = f.type === 'select' ? 'Choose one.' : 'This is required.';
      continue;
    }
    if (blank || f.type === 'check') continue;
    if (f.type === 'url' && !(/^https?:\/\/[^\s/.]+\.[^\s]+$/i.test(x) || (f.allowLocal && /^\/media\/[\w/.-]+$/.test(x)))) errs[f.name] = 'Enter a full link that starts with https://';
    else if (f.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) errs[f.name] = 'Enter a valid email address.';
    else if (f.type === 'number' && (Number.isNaN(x) || (f.min != null && x < f.min) || (f.maxv != null && x > f.maxv))) errs[f.name] = `Enter a number from ${f.min} to ${f.maxv}.`;
    else if (f.type === 'month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(x)) errs[f.name] = 'Use the form YYYY-MM, for example 2021-01.';
    else if (f.pattern && !f.pattern.test(x)) errs[f.name] = f.patternMsg;
  }
  return errs;
}

function showErrors(form, errs) {
  form.querySelectorAll('.fld').forEach((d) => {
    d.classList.remove('bad');
    d.querySelector('.err')?.remove();
    d.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
  });
  let first = null;
  const unplaced = [];
  for (const [name, msg] of Object.entries(errs)) {
    const d = form.querySelector(`.fld[data-f="${CSS.escape(name)}"]`);
    if (!d) {
      unplaced.push(msg);
      continue;
    }
    d.classList.add('bad');
    const el = d.querySelector('input, select, textarea');
    el?.setAttribute('aria-invalid', 'true');
    const e = document.createElement('div');
    e.className = 'err';
    e.innerHTML = icon('alert');
    e.append(document.createTextNode(msg));
    d.append(e);
    d.closest('details')?.setAttribute('open', '');
    first ||= el;
  }
  if (unplaced.length) toast(unplaced.join(' '), { tone: 'err' });
  first?.focus();
}
const mapErrors = (fields) =>
  Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k.split('.').pop().replace(/\[\d+\]$/, ''), [].concat(v).join(' ')]));

function wireTags(root, onDirty) {
  root.querySelectorAll('.tagin').forEach((box) => {
    const input = box.querySelector('input');
    const max = Number(box.dataset.max) || 30;
    const has = (v) => [...box.querySelectorAll('.tg')].some((t) => t.dataset.v.toLowerCase() === v.toLowerCase());
    const add = (raw) => {
      let added = false;
      for (const part of String(raw).split(/[,;\n]/)) {
        const v = part.trim().slice(0, Number(input.maxLength) > 0 ? Number(input.maxLength) : 80);
        if (!v || has(v)) continue;
        if (box.querySelectorAll('.tg').length >= max) {
          toast(`You can add up to ${max} here.`, { tone: 'err' });
          break;
        }
        input.insertAdjacentHTML('beforebegin', chip(v));
        added = true;
      }
      input.value = '';
      if (added) onDirty();
    };
    box.addEventListener('click', (e) => {
      const rm = e.target.closest('.tg button');
      if (rm) {
        rm.closest('.tg').remove();
        onDirty();
        input.focus();
      } else if (e.target === box) input.focus();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        add(input.value);
      } else if (e.key === 'Backspace' && !input.value) {
        const last = [...box.querySelectorAll('.tg')].pop();
        if (last) {
          last.remove();
          onDirty();
        }
      }
    });
    input.addEventListener('blur', () => input.value.trim() && add(input.value));
    input.addEventListener('paste', (e) => {
      const t = e.clipboardData?.getData('text') || '';
      if (/[,;\n]/.test(t)) {
        e.preventDefault();
        add(t);
      }
    });
    const sugg = box.nextElementSibling?.classList.contains('sugg') ? box.nextElementSibling : null;
    sugg?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sugg]');
      if (b) {
        add(b.dataset.sugg);
        b.remove();
      }
    });
  });
}
function wireOffWhen(root) {
  root.querySelectorAll('[data-off-when]').forEach((div) => {
    const cb = root.querySelector(`[name="${CSS.escape(div.dataset.offWhen)}"]`);
    const inp = div.querySelector('input, select');
    if (!cb || !inp) return;
    const sync = () => {
      inp.disabled = cb.checked;
      if (cb.checked) inp.value = '';
    };
    cb.addEventListener('change', sync);
    sync();
  });
}
function updateCounter(root, target) {
  const c = target?.id && root.querySelector(`[data-count="${CSS.escape(target.id)}"]`);
  if (!c) return;
  const max = Number(target.maxLength);
  c.textContent = `${target.value.length} / ${max}`;
  c.classList.toggle('over', target.value.length >= max);
}

/* ------------------------------------------------------------------ unsaved changes */
/** Ends typing in the focused field (fires its change event now), so a save that redraws the form does not leave a stale unsaved flag. */
const settleFocus = () => { if (document.activeElement?.matches?.('input, textarea, select')) document.activeElement.blur(); };
function dirty(key) {
  if (!E) return;
  E.dirty.add(key);
  const st = document.getElementById('edState');
  if (st && key === 'form') {
    st.className = 'state dirty';
    st.innerHTML = `${icon('edit')}Unsaved changes`;
  }
}
const clean = (key) => (key ? E?.dirty.delete(key) : E?.dirty.clear());
const confirmDiscard = () => ask('Discard your changes?', 'Some changes on this page are not saved yet.', { ok: 'Discard changes', cancel: 'Keep editing', danger: true });
/** Runs a save (including its clean-up); leaving the page waits for it, so a save in flight is not reported as unsaved. */
function saving(fn) {
  const run = Promise.resolve().then(fn);
  E.saving = run;
  return run.finally(() => { if (E?.saving === run) E.saving = null; });
}
export async function editorCanLeave() {
  if (E?.saving) await E.saving.catch(() => {});
  if (!E || !E.dirty.size) return true;
  const ok = await confirmDiscard();
  if (ok) E.dirty.clear();
  return ok;
}
export const editorHasChanges = () => !!E?.dirty.size;
export const resetEditor = () => { E = null; };
// Published from the preview page while this editor is kept in memory.
document.addEventListener('people:published', (e) => {
  if (E && E.p.id === e.detail?.id) E.p = { ...E.p, ...e.detail };
});

/* ------------------------------------------------------------------ saving */
async function patchProfile(data) {
  const r = await api(`me/${qs()}`, { method: 'PATCH', body: data });
  E.p = { ...E.p, ...r.profile };
  return E.p;
}
function afterChange() {
  clearCache();
  if (!E.as) session.profile = E.p;
  drawChrome();
  refreshDraft();
}
/** Asks the server whether the draft now differs from what is public, and updates the publish bar. */
async function refreshDraft() {
  const ed = E;
  try {
    const p = await api(`me/${qs()}`);
    if (E !== ed) return;
    Object.assign(E.p, pick(p, ['has_draft', 'is_unpublished', 'is_active', 'approval_status', 'is_listed', 'may_publish', 'membership_status', 'membership_step', 'category_assigned']));
    drawPublishBar();
  } catch {
    /* the bar is refreshed again after the next change */
  }
}
/** The next step for a private profile: become a member, or follow the application on the Join page. */
const JOIN_STEP = {
  none: 'Become a member',
  rejected: 'Apply again',
  pending: 'See your application',
  approved: 'See your membership',
};
function drawPublishBar() {
  const bar = document.getElementById('edPublish');
  if (!bar) return;
  const p = E.p;
  const preview = '#/preview';
  // A profile its owner made cannot be published before the membership is approved and a category assigned.
  if (p.may_publish === false) {
    const step = p.membership_status === 'pending' && p.membership_step === 'awaiting_payment' ? 'Pay the fee' : JOIN_STEP[p.membership_status] || JOIN_STEP.none;
    bar.className = 'publish-bar';
    bar.innerHTML = `<div class="txt">${icon('lock')}<div><b>Private</b>
        <span>Only you and QRARG admins can see your profile. It goes on the Experts page once QRARG approves your membership and assigns your category.</span></div></div>
      <button type="button" class="btn btn-line btn-sm" data-draft="preview">${icon('eye')}Preview</button>
      <a class="btn btn-red btn-sm" href="/qrarg/join">${esc(step)}</a>`;
  } else {
    const blocked = ['pending', 'rejected'].includes(p.approval_status) || (p.is_active === false && !p.is_unpublished);
    const draft = p.is_unpublished || p.has_draft;
    bar.className = `publish-bar${draft && !blocked ? ' draft' : ''}`;
    bar.innerHTML = `<div class="txt">${icon(draft || blocked ? 'eyeOff' : 'check')}<div><b>${blocked ? 'Not public' : p.is_unpublished ? 'Not published yet' : p.has_draft ? 'You have unpublished changes' : 'Everything is published'}</b>
        <span>${blocked ? 'Only you and admins can see this profile.' : draft ? 'Only you can see this draft. Preview it, then publish.' : 'What you change next is saved as a draft first.'}</span></div></div>
      ${p.has_draft && !blocked ? '<button type="button" class="btn btn-text btn-sm" data-draft="discard">Discard changes</button>' : ''}
      <button type="button" class="btn btn-line btn-sm" data-draft="preview">${icon('eye')}Preview</button>
      ${draft && !blocked ? `<button type="button" class="btn btn-red btn-sm" data-draft="publish">${icon('check')}Publish</button>` : ''}`;
  }
  bar.querySelectorAll('[data-draft]').forEach((b) => {
    b.onclick = async () => {
      bar.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      try {
        if (b.dataset.draft === 'discard') {
          if (!(await ask('Discard your unpublished changes?', 'Your profile goes back to the version that is public now. Publications and privacy settings are not affected.', { ok: 'Discard changes', cancel: 'Keep them', danger: true }))) return;
          await api(`me/discard/${qs()}`, { method: 'POST' });
          E.p = await api(`me/${qs()}`);
          E.dirty.clear();
          document.getElementById('edMain').dataset.sec = '';
          afterChange();
          drawSection();
          toast('Changes discarded.');
          return;
        }
        // Include what is still being typed in the open form.
        if (E.dirty.has('form')) await document.querySelector('[data-save]')?.saveNow?.();
        if (E.dirty.size) {
          toast('Finish or cancel the entry you are editing first.', { tone: 'err' });
          return;
        }
        if (b.dataset.draft === 'preview') location.hash = `${preview}?s=${E.section}`;
        else {
          const published = await publishProfile();
          if (published) {
            E.p = { ...E.p, ...published };
            drawChrome();
          }
        }
      } catch (e) {
        toast(e.message, { tone: 'err' });
      } finally {
        if (document.getElementById('edPublish')) drawPublishBar();
      }
    };
  });
}

/** A JSON list stored on the profile (saved with PATCH /me/). */
function jsonList(getList, toPatch) {
  const save = (next) => patchProfile(toPatch(next));
  return {
    items: () => getList() || [],
    create: (v) => save([...(getList() || []), v]),
    update: (item, v, i) => {
      const next = [...getList()];
      next[i] = { ...item, ...v };
      return save(next);
    },
    remove: async (item, i) => {
      const before = [...getList()];
      await save(before.filter((_, k) => k !== i));
      return () => save(before);
    },
    move: (from, to) => {
      const next = [...getList()];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return save(next);
    },
  };
}
/** Education or experience: separate records, like the live member API. */
function collection(kind) {
  const url = (id) => `my-${kind}/${id ? `${encodeURIComponent(id)}/` : ''}${qs()}`;
  const reload = async () => { E.p[kind] = await api(url()); };
  return {
    items: () => E.p[kind] || [],
    create: async (v) => { await api(url(), { method: 'POST', body: v }); await reload(); },
    update: async (item, v) => { await api(url(item.id), { method: 'PATCH', body: v }); await reload(); },
    remove: async (item) => {
      await api(url(item.id), { method: 'DELETE' });
      await reload();
      const { id: _id, created_at: _c, person: _p, order: _o, ...keep } = item;
      return async () => { await api(url(), { method: 'POST', body: keep }); await reload(); };
    },
    move: null,
  };
}
const PUB_KEYS = ['title', 'type', 'author_names', 'journal', 'publisher', 'year', 'month', 'volume', 'issue', 'pages', 'doi', 'isbn', 'issn', 'quartile', 'impact_factor', 'citations', 'database', 'is_peer_reviewed', 'is_open_access', 'is_ongoing', 'pdf_url', 'external_url', 'abstract', 'keywords'];
function publications() {
  const url = (id) => `my-publications/${id ? `${encodeURIComponent(id)}/` : ''}${qs()}`;
  const reload = async () => { E.pubs = await api(url()); };
  return {
    items: () => E.pubs,
    create: async (v) => { await api(url(), { method: 'POST', body: v }); await reload(); },
    update: async (item, v) => { await api(url(item.id), { method: 'PATCH', body: v }); await reload(); },
    remove: async (item) => {
      await api(url(item.id), { method: 'DELETE' });
      await reload();
      const keep = pick(item, PUB_KEYS);
      return async () => { await api(url(), { method: 'POST', body: keep }); await reload(); };
    },
    move: null,
  };
}

/* ------------------------------------------------------------------ list editor: add, edit, delete, reorder */
const LE_STATE = {};
class ListEditor {
  constructor(o) {
    Object.assign(this, { pageSize: 0, searchable: false, addOnTop: false, noun: 'entry', ...o });
    this.id = `le-${o.key}`;
    const st = LE_STATE[`${E.key}:${o.key}`] || {};
    this.q = st.q || '';
    this.shown = st.shown || this.pageSize || Infinity;
    this.open = null;
    this.prefill = null;
  }
  remember() { LE_STATE[`${E.key}:${this.key}`] = { q: this.q, shown: this.shown }; }
  text(item) { return Object.values(item).filter((x) => typeof x === 'string' || Array.isArray(x)).flat().join(' '); }
  html() { return `<div class="le" id="${this.id}">${this.inner()}</div>`; }
  inner() {
    const n = this.items().length;
    const tools = this.searchable && n > 5
      ? `<div class="le-tools"><label class="search">${icon('search')}<input data-le-search placeholder="${esc(this.searchLabel || 'Search')}" value="${esc(this.q)}" aria-label="${esc(this.searchLabel || 'Search')}"></label>${this.note ? `<span class="note">${esc(this.note)}</span>` : ''}</div>`
      : this.note ? `<div class="le-tools"><span class="note" style="margin-left:0">${esc(this.note)}</span></div>` : '';
    const add = this.open === 'new' ? this.formHtml(this.prefill || {}, 'new') : `<button type="button" class="btn btn-line le-add" data-le="add">${icon('plus')}${esc(this.addLabel)}</button>`;
    const rows = `<div data-le-rows class="le">${this.rowsHtml()}</div>`;
    return this.addOnTop ? `${tools}${add}${rows}` : `${tools}${rows}${add}`;
  }
  rowsHtml() {
    const all = this.items();
    let rows = all.map((item, index) => ({ item, index }));
    if (this.q) {
      const q = this.q.toLowerCase();
      rows = rows.filter(({ item }) => this.text(item).toLowerCase().includes(q));
    }
    if (!all.length) return this.open === 'new' ? '' : `<div class="le-empty"><b>${esc(this.empty[0])}</b>${esc(this.empty[1])}</div>`;
    if (!rows.length) return `<p class="none">Nothing matches “${esc(this.q)}”.</p>`;
    let html = rows.slice(0, this.shown).map(({ item, index }) => (this.open === index ? this.formHtml(item, index) : this.itemHtml(item, index, all.length))).join('');
    if (rows.length > this.shown) html += `<button type="button" class="btn btn-line btn-sm le-more" data-le="more">Show more (${rows.length - this.shown} more)</button>`;
    return html;
  }
  itemHtml(item, index, n) {
    const lock = this.locked?.(item);
    const name = esc(short(this.title(item), 80));
    const canMove = this.move && !this.q && n > 1;
    return `<div class="le-item${lock ? ' locked' : ''}${item.hidden ? ' dim' : ''}" data-i="${index}">
      <div class="le-sum">${this.summary(item)}</div>
      <div class="le-act">${this.extraActions ? this.extraActions(item, index) : ''}
        ${canMove ? `<button type="button" class="icon-btn" data-le="up"${index === 0 ? ' disabled' : ''} aria-label="Move ${name} up" title="Move up">${icon('up')}</button><button type="button" class="icon-btn" data-le="down"${index === n - 1 ? ' disabled' : ''} aria-label="Move ${name} down" title="Move down">${icon('down')}</button>` : ''}
        ${lock ? `<span class="icon-btn" title="${esc(lock)}" role="img" aria-label="${esc(lock)}">${icon('lock')}</span>` : `<button type="button" class="icon-btn" data-le="edit" aria-label="Edit ${name}" title="Edit">${icon('edit')}</button><button type="button" class="icon-btn danger" data-le="del" aria-label="Delete ${name}" title="Delete">${icon('trash')}</button>`}
      </div></div>`;
  }
  formHtml(item, index) {
    const isNew = index === 'new';
    const values = isNew ? { ...(this.defaults || {}), ...item } : this.toForm ? this.toForm(item) : item;
    const main = this.fields.filter((f) => !f.more);
    const more = this.fields.filter((f) => f.more);
    const filled = (f) => { const x = values[f.name]; return x != null && x !== '' && x !== false && !(Array.isArray(x) && !x.length); };
    return `<form class="le-form" novalidate${isNew ? '' : ` data-i="${index}"`}>
      <h4>${icon(isNew ? 'plus' : 'edit')}${esc(isNew ? this.addLabel : `Edit ${this.noun}`)}</h4>
      ${isNew && this.formTop ? this.formTop() : ''}
      <div class="form">${main.map((f) => fieldHtml(f, values[f.name])).join('')}</div>
      ${more.length ? `<details class="bibtex" style="margin-top:14px"${more.some(filled) ? ' open' : ''}><summary>${icon('plus')}More details <span style="font-weight:400;color:var(--muted)">(optional)</span></summary><div class="form" style="margin-top:12px">${more.map((f) => fieldHtml(f, values[f.name])).join('')}</div></details>` : ''}
      ${this.formNote ? `<p class="help" style="margin:12px 0 0">${esc(this.formNote)}</p>` : ''}
      <div class="le-btns"><button type="submit" class="btn btn-red btn-sm">${icon('check')}${isNew ? `Add ${esc(this.noun)}` : 'Save changes'}</button><button type="button" class="btn btn-text btn-sm" data-le="cancel">Cancel</button><span class="grow"></span>${!isNew && !this.locked?.(item) ? `<button type="button" class="btn btn-text btn-sm" data-le="del" style="color:var(--red-d)">${icon('trash')}Delete</button>` : ''}</div>
    </form>`;
  }
  mount(focus = false) {
    const root = document.getElementById(this.id);
    if (!root) return;
    root.onclick = (e) => this.click(e);
    root.onsubmit = (e) => {
      e.preventDefault();
      this.submit(e.target.closest('form'));
    };
    root.oninput = (e) => {
      if (e.target.matches('[data-le-search]')) {
        this.q = e.target.value;
        this.shown = this.pageSize || Infinity;
        this.remember();
        root.querySelector('[data-le-rows]').innerHTML = this.rowsHtml();
        this.wireForm(root);
        return;
      }
      updateCounter(root, e.target);
      if (e.target.isConnected && e.target.closest('.le-form')) dirty(this.id);
    };
    root.onchange = (e) => { if (e.target.isConnected && e.target.closest('.le-form')) dirty(this.id); };
    this.wireForm(root);
    const form = root.querySelector('.le-form');
    if (focus && form) {
      form.scrollIntoView({ block: 'center', behavior: 'smooth' });
      form.querySelector('input:not([type=checkbox]), select, textarea')?.focus({ preventScroll: true });
    }
  }
  wireForm(root) {
    const form = root.querySelector('.le-form');
    if (!form) return;
    wireTags(form, () => dirty(this.id));
    wireOffWhen(form);
    this.onForm?.(form);
  }
  refresh(focus = false) {
    const root = document.getElementById(this.id);
    if (!root) return;
    root.innerHTML = this.inner();
    this.mount(focus);
  }
  async openForm(index, prefill = null) {
    if (this.open !== null && E.dirty.has(this.id) && !(await confirmDiscard())) return;
    clean(this.id);
    this.open = index;
    this.prefill = prefill;
    this.refresh(true);
  }
  async click(e) {
    const b = e.target.closest('[data-le]');
    if (!b) return;
    const act = b.dataset.le;
    const i = Number(b.closest('[data-i]')?.dataset.i);
    if (act === 'add') return this.openForm('new');
    if (act === 'edit') return this.openForm(i);
    if (act === 'cancel') {
      this.open = null;
      this.prefill = null;
      clean(this.id);
      return this.refresh();
    }
    if (act === 'more') {
      this.shown += this.pageSize;
      this.remember();
      return this.refresh();
    }
    if (act === 'del') return this.del(i);
    if (act === 'up' || act === 'down') return this.moveBy(i, act === 'up' ? -1 : 1, act);
    return this.onAction?.(act, this.items()[i], i);
  }
  async submit(form) {
    if (!form) return;
    settleFocus();
    const values = readForm(form, this.fields);
    const errs = { ...validate(this.fields, values), ...(this.check?.(values) || {}) };
    if (Object.keys(errs).length) {
      showErrors(form, errs);
      return;
    }
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    const isNew = this.open === 'new';
    const data = this.fromForm ? this.fromForm(values) : values;
    await saving(async () => {
      try {
        if (isNew) await this.create(data);
        else await this.update(this.items()[this.open], data, this.open);
        clean(this.id);
        afterChange();
        drawSection();
        toast(isNew ? `${this.noun[0].toUpperCase()}${this.noun.slice(1)} added.${this.addedNote ? ` ${this.addedNote}` : ''}` : `Changes saved.${this.addedNote && !E.user.is_superuser ? ` ${this.addedNote}` : ''}`);
      } catch (err) {
        btn.disabled = false;
        if (err.status === 400) {
          showErrors(form, mapErrors(err.fields));
          toast('Please fix the highlighted fields.', { tone: 'err' });
        } else toast(err.message, { tone: 'err' });
      }
    });
  }
  async del(i) {
    const item = this.items()[i];
    if (!item) return;
    try {
      const undo = await this.remove(item, i);
      clean(this.id);
      afterChange();
      drawSection();
      toast(`Deleted “${short(this.title(item), 50)}”.`, {
        undo: undo && (async () => {
          try {
            await undo();
            afterChange();
            drawSection();
            toast('Restored.');
          } catch (e) {
            toast(e.message, { tone: 'err' });
          }
        }),
      });
    } catch (e) {
      toast(e.message, { tone: 'err' });
    }
  }
  async moveBy(i, d, act) {
    const j = i + d;
    if (j < 0 || j >= this.items().length) return;
    try {
      await this.move(i, j);
      afterChange();
      drawSection();
      document.querySelector(`#${this.id} [data-i="${j}"] [data-le="${act}"]:not(:disabled)`)?.focus();
    } catch (e) {
      toast(e.message, { tone: 'err' });
    }
  }
}

/* ------------------------------------------------------------------ field sets */
const PERSONAL = [
  F('title', 'Title', 'text', { max: 20, placeholder: 'Dr', suggestions: SUGGEST.titles, optional: true, help: 'Shown before your name, for example Dr or Prof.' }),
  F('first_name', 'First name', 'text', { required: true, max: 60, placeholder: 'Ayesha', autocomplete: 'given-name' }),
  F('last_name', 'Last name', 'text', { max: 60, placeholder: 'Rahman', autocomplete: 'family-name' }),
  F('designation', 'Current position', 'text', { required: true, max: 120, placeholder: 'Assistant Professor', help: 'A short job title. It is shown on your card on the Experts page.' }),
  F('professional_title', 'Full professional title', 'text', { full: true, max: 200, optional: true, placeholder: 'Assistant Professor, Department of CSE, University of Dhaka' }),
  F('institution', 'Institution or company', 'text', { max: 200, placeholder: 'University of Dhaka', help: 'Where you work or study now.' }),
  F('university', 'Full name and country', 'text', { max: 200, optional: true, placeholder: 'University of Dhaka, Bangladesh', help: 'Shown on your profile if filled in.' }),
  F('department', 'Department', 'text', { max: 160, optional: true, placeholder: 'Department of Computer Science and Engineering (CSE)' }),
  F('location', 'City and country', 'text', { max: 120, placeholder: 'Dhaka, Bangladesh' }),
  F('nationality', 'Nationality', 'text', { max: 60, optional: true, placeholder: 'Bangladeshi' }),
];
const LINKS = [
  F('email', 'Public email', 'email', { max: 200, placeholder: 'name@university.edu', autocomplete: 'email', help: 'Shown on your profile so people can contact you.' }),
  F('phone', 'Phone', 'tel', { max: 30, optional: true, placeholder: '+880 1711 000000', pattern: /^\+?[\d\s().-]{6,30}$/, patternMsg: 'Use digits, spaces and + ( ) - only.', help: 'Only signed-in members see it, unless you change that under Privacy.' }),
  F('linkedin_url', 'LinkedIn', 'url', { placeholder: 'https://www.linkedin.com/in/your-name' }),
  F('google_scholar_url', 'Google Scholar', 'url', { placeholder: 'https://scholar.google.com/citations?user=…' }),
  F('orcid_id', 'ORCID iD', 'text', { max: 19, placeholder: '0000-0002-1825-0097', pattern: /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/, patternMsg: 'Use the form 0000-0002-1825-0097.' }),
  F('researchgate_url', 'ResearchGate', 'url', { placeholder: 'https://www.researchgate.net/profile/Your-Name' }),
  F('scopus_url', 'Scopus', 'url', { placeholder: 'https://www.scopus.com/authid/detail.uri?authorId=…' }),
  F('github_url', 'GitHub', 'url', { placeholder: 'https://github.com/your-name' }),
  F('website_url', 'Personal website', 'url', { placeholder: 'https://your-site.com' }),
  F('facebook_url', 'Facebook', 'url', { optional: true, placeholder: 'https://www.facebook.com/your-name' }),
  F('twitter_url', 'X (Twitter)', 'url', { optional: true, placeholder: 'https://x.com/your-name' }),
];
const EDUCATION = [
  F('degree', 'Degree', 'select', { required: true, options: choose(Object.entries(DEGREES)) }),
  F('field_of_study', 'Field of study', 'text', { required: true, max: 160, placeholder: 'Mechatronics Engineering' }),
  F('institution', 'Institution', 'text', { required: true, max: 200, full: true, placeholder: 'Bangladesh University of Engineering and Technology (BUET)' }),
  F('start_year', 'Started', 'number', { min: 1950, maxv: 2100, placeholder: '2016' }),
  F('end_year', 'Finished', 'number', { min: 1950, maxv: 2100, placeholder: '2020', offWhen: 'is_current', help: 'Expected year if you are still studying.' }),
  F('is_current', 'I am studying here now', 'check'),
  F('cgpa', 'Result / CGPA', 'text', { max: 30, placeholder: '3.75 / 4.00' }),
  F('location', 'City and country', 'text', { max: 120, placeholder: 'Dhaka, Bangladesh', more: true }),
  F('dissertation_title', 'Thesis or final project', 'text', { max: 300, full: true, placeholder: 'Robot-assisted knee rehabilitation with adaptive control', more: true }),
  F('supervisor_name', 'Supervisor', 'text', { max: 120, placeholder: 'Prof. A. Rahman', more: true }),
  F('details', 'Notes', 'textarea', { max: 1000, rows: 3, full: true, placeholder: 'Scholarships, honours, main courses…', more: true }),
];
const EXPERIENCE = [
  F('position', 'Position', 'text', { required: true, max: 160, placeholder: 'Assistant Professor' }),
  F('institution', 'Organisation', 'text', { required: true, max: 200, placeholder: 'University of Dhaka, or Example Automation Ltd.' }),
  F('employment_type', 'Full-time or part-time', 'select', { required: true, options: choose(EMPLOYMENT.map((x) => [x, x])) }),
  F('sector', 'Type of work', 'select', { required: true, options: choose(Object.entries(SECTORS)), help: 'Academic and research jobs add up to your teaching and research years. The others add up to industry years.' }),
  F('start', 'Started', 'month', { required: true, placeholder: 'YYYY-MM, for example 2021-01' }),
  F('end', 'Ended', 'month', { placeholder: 'YYYY-MM', offWhen: 'is_current' }),
  F('is_current', 'I work here now', 'check'),
  F('country', 'Country', 'text', { max: 80, placeholder: 'Bangladesh', suggestions: SUGGEST.countries, help: 'Used for the years-by-country summary.' }),
  F('city', 'City', 'text', { max: 80, optional: true, placeholder: 'Dhaka' }),
  F('department', 'Department or team', 'text', { max: 160, optional: true, placeholder: 'Department of CSE' }),
  F('details', 'What you did', 'textarea', { full: true, max: 2000, rows: 3, placeholder: 'Main duties and results. For example: taught 4 courses a semester, led the robotics lab, supervised 12 BSc theses.' }),
];
const SUBJECT = [
  F('title', 'Subject', 'text', { required: true, max: 160, placeholder: 'Control Systems' }),
  F('code', 'Course code', 'text', { max: 30, optional: true, placeholder: 'EEE 401' }),
  F('level', 'Level', 'select', { options: choose(['Undergraduate', 'Postgraduate', 'Diploma', 'Training', 'Other'].map((x) => [x, x])) }),
  F('times', 'Times taught', 'number', { min: 0, maxv: 500, placeholder: '6', help: 'Semesters or batches.' }),
  F('institution', 'Where', 'text', { max: 200, full: true, optional: true, placeholder: 'University of Dhaka' }),
];
const SUPERVISION = [
  F('level', 'Level', 'select', { required: true, options: choose(['BSc / undergraduate', 'MSc / masters', 'PhD', 'PhD (co-supervisor)', 'Postdoc', 'Other'].map((x) => [x, x])) }),
  F('completed', 'Completed', 'number', { min: 0, maxv: 2000, placeholder: '24' }),
  F('ongoing', 'Ongoing now', 'number', { min: 0, maxv: 2000, placeholder: '3' }),
];
const APPLICATION = [
  F('title', 'Application or project', 'text', { required: true, max: 200, full: true, placeholder: 'Vision-based fault detection on a textile production line' }),
  F('organization', 'Company or partner', 'text', { max: 200, placeholder: 'Example Textiles Ltd.' }),
  F('role', 'Your role', 'text', { max: 120, placeholder: 'Technical lead' }),
  F('year', 'Year', 'text', { max: 40, placeholder: '2023, or 2021 – 2023' }),
  F('link', 'Link', 'url', { optional: true, placeholder: 'https://…' }),
  F('description', 'Impact', 'textarea', { full: true, max: 1500, rows: 3, placeholder: 'What changed because of it. For example: used on 3 production lines, cut downtime by about 20%.' }),
];
const SKILL_GROUP = [
  F('group', 'Group', 'text', { required: true, max: 40, placeholder: 'Programming', suggestions: SUGGEST.skillGroups }),
  F('items', 'Skills', 'tags', { required: true, full: true, maxItems: 40, itemMax: 60, placeholder: 'Type a skill and press Enter', suggestions: SUGGEST.skills }),
];
const LANGUAGE = [
  F('name', 'Language', 'text', { required: true, max: 40, placeholder: 'English', suggestions: SUGGEST.languages }),
  F('level', 'Level', 'select', { required: true, options: choose(LANG_LEVELS.map((x) => [x, x])) }),
];
const ACHIEVEMENT = [
  F('title', 'Award or achievement', 'text', { required: true, max: 200, full: true, placeholder: 'Best Paper Award' }),
  F('organization', 'Given by', 'text', { max: 200, placeholder: 'IEEE International Conference on Robotics' }),
  F('year', 'Year', 'text', { max: 40, placeholder: '2024' }),
  F('level', 'Level', 'select', { options: choose(['International', 'National', 'Regional', 'Institutional'].map((x) => [x, x])) }),
  F('link', 'Link', 'url', { optional: true, placeholder: 'https://…' }),
  F('description', 'Details', 'textarea', { full: true, max: 1000, rows: 2, optional: true, placeholder: 'What it was for.' }),
];
const TRAINING = [
  F('title', 'Course or training', 'text', { required: true, max: 200, full: true, placeholder: 'Deep Learning for Robotics' }),
  F('type', 'Type', 'select', { options: choose(['Short course', 'Workshop', 'Training', 'Online course', 'Bootcamp', 'Seminar', 'Summer school', 'Other'].map((x) => [x, x])) }),
  F('provider', 'Provider', 'text', { max: 200, placeholder: 'Coursera, BUET, IEEE…' }),
  F('year', 'Year', 'text', { max: 40, placeholder: '2023' }),
  F('duration', 'Duration', 'text', { max: 60, placeholder: '6 weeks, or 40 hours' }),
  F('link', 'Certificate link', 'url', { optional: true, full: true, placeholder: 'https://…' }),
];
const MEMBERSHIP = [F('title', 'Certification or membership', 'text', { required: true, max: 200, full: true, placeholder: 'IEEE Senior Member, or Chartered Engineer (CEng)' })];
const CUSTOM_ITEM = [
  F('title', 'Title', 'text', { required: true, max: 200, full: true, placeholder: 'Keynote: Robots that help people walk again' }),
  F('subtitle', 'Where / with whom', 'text', { max: 200, placeholder: 'Example Robotics Summit, Dhaka' }),
  F('date', 'Date', 'text', { max: 40, placeholder: 'March 2024' }),
  F('link', 'Link', 'url', { optional: true, full: true, placeholder: 'https://…' }),
  F('description', 'Details', 'textarea', { full: true, max: 1500, rows: 2, optional: true, placeholder: 'A sentence or two.' }),
];
const PUBLICATION = [
  F('type', 'Type', 'select', { required: true, options: choose(Object.entries(PUB_TYPES)) }),
  F('year', 'Year', 'number', { min: 1950, maxv: 2100, placeholder: '2024' }),
  F('title', 'Title', 'text', { required: true, max: 400, full: true, placeholder: 'Quantum-inspired path planning for mobile robots' }),
  F('author_names', 'Authors', 'lines', { full: true, rows: 3, placeholder: 'One author per line, in the published order:\nA. Rahman\nB. Hossain', help: 'Your name is found automatically to count single-author and first-author papers.' }),
  F('journal', 'Journal or conference', 'text', { max: 300, full: true, placeholder: 'IEEE Access, or Proc. IEEE ICRA 2024' }),
  F('doi', 'DOI', 'text', { max: 200, placeholder: '10.1109/ACCESS.2024.1234567', help: 'Only the DOI, or paste the full doi.org link.' }),
  F('is_ongoing', 'Not published yet (accepted or under review)', 'check'),
  F('quartile', 'Journal quartile', 'select', { options: choose(['Q1', 'Q2', 'Q3', 'Q4'].map((x) => [x, x])), more: true }),
  F('impact_factor', 'Impact factor', 'number', { min: 0, maxv: 500, step: '0.001', placeholder: '3.9', more: true }),
  F('citations', 'Citations', 'number', { min: 0, maxv: 1000000, placeholder: '12', more: true }),
  F('database', 'Indexed in', 'text', { max: 120, placeholder: 'Scopus, Web of Science', more: true }),
  F('publisher', 'Publisher', 'text', { max: 200, placeholder: 'IEEE', more: true }),
  F('month', 'Month', 'select', { options: choose(MONTHS.map((m, i) => [String(i + 1), m])), more: true }),
  F('volume', 'Volume', 'text', { max: 40, placeholder: '12', more: true }),
  F('issue', 'Issue', 'text', { max: 40, placeholder: '3', more: true }),
  F('pages', 'Pages', 'text', { max: 40, placeholder: '101–118', more: true }),
  F('isbn', 'ISBN', 'text', { max: 40, placeholder: '978-3-16-148410-0', more: true }),
  F('issn', 'ISSN', 'text', { max: 40, placeholder: '2169-3536', more: true }),
  F('pdf_url', 'PDF link', 'url', { placeholder: 'https://…/paper.pdf', more: true }),
  F('external_url', 'Publisher page', 'url', { placeholder: 'https://ieeexplore.ieee.org/document/…', more: true }),
  F('is_peer_reviewed', 'Peer reviewed', 'check', { more: true }),
  F('is_open_access', 'Open access', 'check', { more: true }),
  F('keywords', 'Keywords', 'tags', { full: true, maxItems: 30, itemMax: 60, placeholder: 'Type a keyword and press Enter', more: true }),
  F('abstract', 'Abstract', 'textarea', { full: true, max: 5000, rows: 4, placeholder: 'Paste the abstract.', more: true }),
];

/* Checks shared by the section lists and the CV review. */
const EDU_CHECK = (v) => (v.start_year && v.end_year && v.end_year < v.start_year ? { end_year: 'This is before the start year.' } : null);
const EXP_CHECK = (v) => {
  if (!v.is_current && !v.end) return { end: 'Add when it ended, or tick “I work here now”.' };
  if (!v.is_current && v.end && v.start && v.end < v.start) return { end: 'This is before the start.' };
  return null;
};
const SUP_CHECK = (v) => (!v.completed && !v.ongoing ? { completed: 'Add how many are completed or ongoing.' } : null);
const SKILL_CHECK = (v) => (v.group.includes(':') ? { group: 'Leave out the colon.' } : v.items.some((x) => x.includes(',')) ? { items: 'Add one skill per tag (no commas).' } : null);
const LANG_CHECK = (v) => (/[()]/.test(v.name) ? { name: 'Leave out brackets.' } : null);
const cleanDoi = (doi) => String(doi || '').replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '').trim();
const PUB_CHECK = (v) => {
  const errs = {};
  if (!v.year && !v.is_ongoing) errs.year = 'Add the year, or tick “Not published yet”.';
  const doi = cleanDoi(v.doi);
  if (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)) errs.doi = 'A DOI looks like 10.1109/ACCESS.2024.1234567.';
  return errs;
};
const pubFromForm = (v) => ({ ...v, doi: cleanDoi(v.doi), month: v.month ? Number(v.month) : null });

/* ------------------------------------------------------------------ sections */
const SECTIONS = [
  { id: 'start', group: 'Getting started', title: 'Overview & category', icon: 'layers', desc: 'Suggest your category and see what is left to add.', render: secStart },
  { id: 'cv', group: 'Getting started', title: 'Fill from your CV', icon: 'upload', desc: 'Upload your CV, then choose what to add: degrees, jobs, publications, skills and more. It is read in your browser.', render: secCv },
  { id: 'personal', group: 'Basics', title: 'Personal information', icon: 'user', desc: 'Your name, current position and where you work. Shown at the top of your profile.', render: secPersonal, filled: (p) => !!(p.first_name && p.designation) },
  { id: 'photo', group: 'Basics', title: 'Photo & CV', icon: 'image', desc: 'A clear photo and a downloadable CV make your profile complete.', render: secPhoto, filled: (p) => !!p.image_url },
  { id: 'links', group: 'Basics', title: 'Contact & links', icon: 'link', desc: 'How people can reach you, and your profiles on other sites.', render: secLinks, filled: (p) => !!(p.linkedin_url || p.google_scholar_url || p.orcid_id || p.website_url || p.researchgate_url || p.github_url) },
  { id: 'about', group: 'Basics', title: 'About & research focus', icon: 'target', desc: 'A short introduction and the topics you work on.', render: secAbout, filled: (p) => (p.bio || '').length >= 40 },
  { id: 'education', group: 'Background', title: 'Education', icon: 'cap', desc: 'Your degrees, with results and thesis if you like. Sorted with the latest first.', render: secEducation, filled: (p) => !!p.education?.length },
  { id: 'experience', group: 'Background', title: 'Experience', icon: 'brief', desc: 'Every job, with dates and whether it was full-time or part-time. Years are added up for you by type of work and by country.', render: secExperience, filled: (p) => !!p.experience?.length },
  { id: 'teaching', group: 'Background', title: 'Teaching & supervision', icon: 'teach', desc: 'Your faculty, the subjects you teach, and how many students you have supervised at each level.', render: secTeaching, filled: (p) => !!(p.teaching?.subjects?.length || p.teaching?.supervision?.length) },
  { id: 'industry', group: 'Background', title: 'Industry & applications', icon: 'factory', desc: 'The industries you work with and real-world uses of your work.', render: secIndustry, filled: (p) => !!(p.industry_applications?.length || p.industry_domains?.length) },
  { id: 'skills', group: 'Skills & work', title: 'Skills & languages', icon: 'tool', desc: 'Technical skills in groups, and the languages you speak.', render: secSkills, filled: (p) => !!(p.skills?.length || p.languages?.length) },
  { id: 'publications', group: 'Skills & work', title: 'Publications', icon: 'file', desc: 'Your papers with links. Citations and quartiles feed the publication scores on your profile.', render: secPublications, filled: () => E.pubs.length > 0 },
  { id: 'achievements', group: 'Skills & work', title: 'Achievements & awards', icon: 'award', desc: 'Prizes, honours, grants and other recognition.', render: secAchievements, filled: (p) => !!p.achievements?.length },
  { id: 'training', group: 'Skills & work', title: 'Courses, training & memberships', icon: 'cert', desc: 'Short courses, workshops and trainings you completed, and professional memberships.', render: secTraining, filled: (p) => !!(p.trainings?.length || p.certifications?.length) },
  { id: 'custom', group: 'Skills & work', title: 'Your own sections', icon: 'grid', desc: 'Anything else worth showing: patents, talks, reviewer roles, media and more.', render: secCustom, filled: (p) => !!p.custom_sections?.length },
  { id: 'privacy', group: 'Settings', title: 'Privacy', icon: 'shield', desc: 'Choose who can see each part of your profile.', render: secPrivacy },
  { id: 'data', group: 'Settings', title: 'Import & export', icon: 'download', desc: 'Download your profile as a file, bring details in from a file, or print it as a CV.', render: secData },
];
const visibleSections = () => SECTIONS;

/* ------------------------------------------------------------------ entry point */
export async function renderEditor(app, sectionId) {
  const user = await loadSession();
  if (!user) {
    return gate(app, 'user', 'Sign in to build your profile', 'Use the same account as the main QRARG website. New to QRARG? Create a free account on the Join page.', [[signInUrl('#/edit'), 'Sign in', 'btn-red'], ['/qrarg/join', 'Create an account', 'btn-line']]);
  }
  const as = null; // your own profile only: admins edit other profiles in QRARG Admin
  const key = `${user.id}:me`;
  if (!E || E.key !== key) {
    app.innerHTML = `<div class="wrap"><div class="loading-block">${loaderHtml('Opening your profile')}</div></div>`;
    let p;
    try {
      p = await api('me/');
    } catch (e) {
      if (e.status === 404) {
        // Every signed-in account may build a profile. A server that still keeps profiles for members says so.
        if (e.fields.can_create !== false) return renderOnboarding(app, user);
        return gate(app, 'user', 'Become a member first', 'Profiles are for QRARG members on this server. Choose a plan and apply first.', [['/qrarg/join', 'See the membership plans', 'btn-red'], ['#/', 'Back to Experts', 'btn-line']]);
      }
      return gate(app, 'alert', 'Could not open your profile', e.message, [['#/', 'Back to Experts', 'btn-line']]);
    }
    E = { key, as, user, p, pubs: [], section: 'start', dirty: new Set(), areas: [] };
    const [pubs, dash] = await Promise.allSettled([api(`my-publications/${qs()}`), get('team-dashboard/')]);
    E.pubs = pubs.status === 'fulfilled' ? pubs.value : [];
    if (dash.status === 'fulfilled') E.areas = [...new Set((dash.value.all_members || []).flatMap((m) => m.research_interests || []))];
    if (!as) session.profile = p;
  }
  E.user = user;
  E.section = visibleSections().some((s) => s.id === sectionId) ? sectionId : E.section || 'start';
  document.title = 'Edit my profile · QRARG Experts';
  if (!document.getElementById('edMain')) {
    app.innerHTML = `<div class="wrap" id="edWrap"><div class="ed-head" id="edHead"></div><div id="edPublish"></div><div id="edNotice"></div>
      <div class="ed"><nav class="ed-nav" id="edNav" aria-label="Profile sections"></nav><main class="ed-main" id="edMain"></main></div></div>`;
  }
  drawChrome();
  drawSection();
  if (window.scrollY > 300) window.scrollTo({ top: 0 });
}

function gate(app, ic, title, text, buttons) {
  app.innerHTML = `<div class="wrap"><div class="gate"><div class="ic red">${icon(ic)}</div><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="row">${buttons.map(([href, label, cls]) => `<a class="btn ${cls}" href="${esc(href)}">${esc(label)}</a>`).join('')}</div></div></div>`;
}

function drawChrome() {
  const p = E.p;
  const type = typeOf(p);
  const wrap = document.getElementById('edWrap');
  if (!wrap) return;
  wrap.className = `wrap t-${type}`;
  const { pct } = completeness(p, type, E.pubs.length);
  const st = p.approval_status || 'approved';
  const hidden = p.is_active === false && !p.is_unpublished;
  const [tone, ic, label] = p.is_listed
    ? p.has_draft ? ['pending', 'clock', 'Live, with unpublished changes'] : ['approved', 'check', 'Live']
    : st === 'rejected' ? ['rejected', 'alert', 'Taken down']
      : hidden ? ['rejected', 'alert', 'Hidden by an admin']
        : st === 'pending' ? ['pending', 'clock', 'Awaiting approval']
          : p.may_publish === false ? ['pending', 'lock', 'Private'] : ['pending', 'clock', 'Not published'];
  document.getElementById('edHead').innerHTML = `${photo(p, 'av')}
    <div class="who"><h1>My profile</h1><p>${esc(p.display_name)} · ${esc(p.designation || 'Add your position')}</p>
      <div class="chips"><span class="chip tone" title="${p.category_assigned ? 'Category assigned by QRARG' : 'Your suggested category'}">${icon(TYPES[type].icon)}${esc(TYPES[type].label)}${p.category_assigned ? '' : ' (suggested)'}</span><span class="status ${tone}">${icon(ic)}${esc(label)}</span></div></div>
    <div class="ring" style="--p:${pct}" title="Profile ${pct}% complete" role="img" aria-label="Profile ${pct}% complete"><b>${pct}%</b></div>
    <div class="acts">${p.is_listed ? `<a class="btn btn-text btn-sm" href="#/p/${encodeURIComponent(p.slug)}">${icon('ext')}Public profile</a>` : ''}</div>`;
  document.getElementById('edNotice').innerHTML = membershipNotice(p) || (st === 'pending'
    ? `<div class="notice">${icon('clock')}<div><b>Waiting for approval.</b> A QRARG admin will check your profile before it goes public. You can keep editing in the meantime; only you and admins can see it.</div></div>`
    : st === 'rejected' ? `<div class="notice red">${icon('alert')}<div><b>Taken down.</b> ${p.moderation_note ? `Admin note: “${esc(p.moderation_note)}”` : 'A QRARG admin took this profile down. Contact them if you think this is a mistake.'}</div></div>`
      : hidden ? `<div class="notice red">${icon('alert')}<div><b>Hidden by an admin.</b> Your profile is not on the Experts page. Contact QRARG if you think this is a mistake.</div></div>` : '');
  drawPublishBar();
  const rec = TYPES[type].sections;
  let group = '';
  document.getElementById('edNav').innerHTML = visibleSections().map((s) => {
    const head = s.group !== group ? `<h6>${esc((group = s.group))}</h6>` : '';
    const dot = s.filled ? (s.filled(p) ? `<span class="dot done" title="Has content">${icon('check')}</span>` : '<span class="dot todo" title="Empty"></span>') : '';
    return `${head}<a href="${secHref(s.id)}"${s.id === E.section ? ' class="on" aria-current="page"' : ''}>${icon(s.icon)}<span>${esc(s.title)}</span>${rec.includes(s.id) ? '<span class="rec" title="Key for your profile type">Key</span>' : ''}${dot}</a>`;
  }).join('');
  // On a phone the menu is a sideways strip: bring the open section into view.
  const nav = document.getElementById('edNav');
  const on = nav.querySelector('a.on');
  if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft += on.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - on.offsetWidth) / 2;
}

/** Where a private profile stands with membership, and what to do next (nothing once it is listed). */
function membershipNotice(p) {
  if (!p.needs_membership || p.is_listed || (p.is_active === false && !p.is_unpublished)) return '';
  const join = (label) => `<a class="btn btn-red btn-sm" href="/qrarg/join" style="margin-left:auto">${esc(label)}</a>`;
  const note = (ic, text, button = '', tone = '') => `<div class="notice ${tone}">${icon(ic)}<div class="grow">${text}</div>${button}</div>`;
  if (p.membership_status === 'pending') {
    return {
      waiver_review: note('clock', '<b>Your fee waiver request is being reviewed.</b> QRARG reads your profile and your reason, then shows you the fee on the Join page. Keep your profile up to date in the meantime.'),
      awaiting_payment: note('clock', '<b>Your fee is ready.</b> Pay it on the Join page to go on with your membership.', join('Pay the fee')),
      submitted: note('clock', '<b>QRARG is checking your payment.</b> Once it is confirmed, an admin reviews your profile and assigns your category.'),
    }[p.membership_step] || note('clock', '<b>Your application is with QRARG.</b> An admin reviews your profile and assigns your category. Then your profile goes on the Experts page.');
  }
  if (p.membership_status === 'rejected') {
    return note('alert', '<b>Your membership application was not approved.</b> Read the note on the Join page, update your profile, then apply again.', join('See the note'), 'red');
  }
  if (p.membership_status === 'approved') return note('clock', '<b>Your membership is approved.</b> A QRARG admin assigns your category next; then your profile goes on the Experts page.');
  return note('info', '<b>Your profile is private.</b> Build it here, then become a member: QRARG reviews your application from this profile. Once approved, it goes on the Experts page.', join('Become a member'), 'blue');
}

/* A list on the same page saving redraws the section: keep what was typed in its form meanwhile. */
function snapshotForm(form) {
  return [...form.querySelectorAll('.fld[data-f]')].map((d) => {
    const tags = d.querySelector('.tagin');
    if (tags) return [d.dataset.f, 'tags', [...tags.querySelectorAll('.tg')].map((t) => t.dataset.v)];
    const el = d.querySelector('input, select, textarea');
    return el.type === 'checkbox' ? [d.dataset.f, 'check', el.checked] : [d.dataset.f, 'value', el.value];
  });
}
function restoreForm(form, snap) {
  for (const [name, kind, v] of snap) {
    const d = form.querySelector(`.fld[data-f="${CSS.escape(name)}"]`);
    if (!d) continue;
    if (kind === 'tags') {
      const input = d.querySelector('.tagin input');
      d.querySelectorAll('.tagin .tg').forEach((t) => t.remove());
      v.forEach((x) => input.insertAdjacentHTML('beforebegin', chip(x)));
      continue;
    }
    const el = d.querySelector('input, select, textarea');
    if (kind === 'check') el.checked = v;
    else el.value = v;
  }
}

function drawSection() {
  const main = document.getElementById('edMain');
  if (!main) return;
  const old = document.getElementById('secForm');
  const keep = old && E.dirty.has('form') && main.dataset.sec === E.section ? snapshotForm(old) : null;
  if (!keep) clean('form');
  // A list form that was open is closed by the redraw.
  [...E.dirty].filter((k) => k.startsWith('le-')).forEach((k) => clean(k));
  main.dataset.sec = E.section;
  const all = visibleSections();
  const idx = all.findIndex((s) => s.id === E.section);
  const sec = all[idx];
  const prev = all[idx - 1];
  const next = all[idx + 1];
  const out = sec.render();
  const type = typeOf(E.p);
  const key = TYPES[type].sections.includes(sec.id);
  main.innerHTML = `<div class="ed-card"><header><div class="hic">${icon(sec.icon)}</div><div><h2>${esc(sec.title)}${key ? ` <span class="chip tone" style="vertical-align:middle;margin-left:6px">${icon('star')}Key for ${esc(TYPES[type].plural.toLowerCase())}</span>` : ''}</h2><p>${esc(sec.desc)}</p></div></header>
    <div class="ed-body" id="edBody">${out.body}</div>
    <div class="ed-foot">${out.save ? `<span class="state" id="edState">${icon('check')}Saved</span>` : `<span class="state">${icon('info')}${esc(out.footNote || 'Saved as soon as you add, edit or delete something.')}</span>`}<span class="grow"></span>
      ${prev ? `<a class="btn btn-text btn-sm" href="${secHref(prev.id)}">${icon('back')}Back</a>` : ''}
      ${out.save ? `<button type="button" class="btn btn-red btn-sm" data-save>${icon('save')}Save</button>` : ''}
      ${next ? `<a class="btn btn-line btn-sm" href="${secHref(next.id)}">Next: ${esc(next.title)}${icon('next')}</a>` : ''}</div></div>`;
  (out.lists || []).forEach((l) => l.mount());
  const form = document.getElementById('secForm');
  if (form && keep) {
    restoreForm(form, keep);
    dirty('form');
  }
  if (form && out.save) {
    wireTags(form, () => dirty('form'));
    wireOffWhen(form);
    form.oninput = (e) => {
      updateCounter(form, e.target);
      dirty('form');
    };
    form.onchange = (e) => { if (e.target.isConnected) dirty('form'); };
    form.onsubmit = (e) => {
      e.preventDefault();
      out.save();
    };
  }
  const saveBtn = main.querySelector('[data-save]');
  if (saveBtn) {
    saveBtn.saveNow = out.save;
    saveBtn.addEventListener('click', () => out.save());
  }
  out.mount?.(main);
}

/** Saves a section's form fields. */
async function saveForm(fields, toPatch, check) {
  const form = document.getElementById('secForm');
  if (!form) return;
  settleFocus();
  const values = readForm(form, fields);
  const errs = { ...validate(fields, values), ...(check?.(values) || {}) };
  if (Object.keys(errs).length) {
    showErrors(form, errs);
    toast('Please fix the highlighted fields.', { tone: 'err' });
    return;
  }
  const btn = document.querySelector('[data-save]');
  if (btn) btn.disabled = true;
  await saving(async () => {
    try {
      await patchProfile(toPatch(values));
      clean('form');
      afterChange();
      drawSection();
      toast(E.p.is_unpublished || E.p.has_draft ? 'Saved to your draft.' : 'Saved.');
    } catch (e) {
      if (btn) btn.disabled = false;
      if (e.status === 400) {
        showErrors(form, mapErrors(e.fields));
        toast('Please fix the highlighted fields.', { tone: 'err' });
      } else toast(e.message, { tone: 'err' });
    }
  });
}
const formHtml = (fields, values) => `<form class="form" id="secForm" novalidate>${fields.map((f) => fieldHtml(f, values?.[f.name])).join('')}</form>`;

/* ---------- Overview & category ---------- */
function typeCard(id, on, locked = false) {
  const T = TYPES[id];
  return `<button type="button" class="type-card t-${id}${on ? ' on' : ''}" data-ptype="${id}" aria-pressed="${on}"${locked ? ' disabled' : ''}><span class="sel">${on ? icon('check') : ''}</span><span class="ic">${icon(T.icon)}</span><b>${esc(T.label)}</b><p>${esc(T.blurb)}</p><span class="shows"><b>Highlights:</b> ${esc(T.shows)}</span></button>`;
}
function secStart() {
  const type = typeOf(E.p);
  const locked = !!E.p.category_assigned;
  const { checks, pct } = completeness(E.p, type, E.pubs.length);
  const todo = [...checks.filter((c) => !c[2]), ...checks.filter((c) => c[2])];
  return {
    body: `<a class="cv-cta" href="${secHref('cv')}"><span class="ic red">${icon('upload')}</span><span class="grow"><b>${CV ? 'Finish adding from your CV' : 'Fill your profile from your CV'}</b><small>${CV ? `${esc(CV.name)} is ready to review.` : 'Upload a PDF or Word file and choose what to add. It is read in your browser.'}</small></span>${icon('next', 'i go')}</a>
      <h3 class="sub">Category <small>${locked ? 'Assigned by QRARG. Ask a QRARG admin if it should change.' : 'Your suggestion. It decides what your profile highlights first; a QRARG admin confirms it when your membership is approved.'}</small></h3>
      <div class="types">${TYPE_IDS.map((id) => typeCard(id, id === type && !!E.p.profile_type, locked)).join('')}</div>
      ${E.p.profile_type ? '' : `<p class="help" style="margin-top:10px">${icon('info')} No category chosen yet, so the profile is shown as <b>${esc(TYPES[type].label)}</b>, based on the QRARG role.${locked ? '' : ' Pick one to suggest it.'}</p>`}
      <h3 class="sub">Your checklist <small>${pct}% complete. Open an item to fill it in.</small></h3>
      <div class="meter" style="margin:0 0 12px"><i style="width:${pct}%"></i></div>
      <div class="todo">${todo.map(([sid, label, ok]) => `<a href="${secHref(sid)}" class="${ok ? 'done' : ''}"><span class="ck">${ok ? icon('check') : ''}</span>${esc(label)}${icon('next', 'i go')}</a>`).join('')}</div>`,
    footNote: locked ? 'Your category is set by QRARG.' : 'Choosing a category saves straight away.',
    mount: (root) => {
      if (locked) return;
      root.querySelectorAll('[data-ptype]').forEach((b) => {
        b.onclick = async () => {
          try {
            await patchProfile({ profile_type: b.dataset.ptype });
            afterChange();
            drawSection();
            toast(`Suggested category: ${TYPES[b.dataset.ptype].label}.`);
          } catch (e) {
            toast(e.message, { tone: 'err' });
          }
        };
      });
    },
  };
}

/* ---------- Basics ---------- */
function secPersonal() {
  return { body: formHtml(PERSONAL, E.p), save: () => saveForm(PERSONAL, (v) => v) };
}
function secLinks() {
  return {
    body: formHtml(LINKS, E.p),
    save: () => saveForm(LINKS, (v) => v),
  };
}
function secAbout() {
  const fields = [
    F('expertise', 'Headline', 'text', { full: true, max: 200, placeholder: 'Robotics, AI and automation', help: 'One line about your expertise, shown under your name.' }),
    F('bio', 'Biography', 'textarea', { full: true, max: 5000, rows: 8, placeholder: 'For example: I am an Assistant Professor of CSE at the University of Dhaka. My research covers robot control and machine learning for healthcare. I am currently building a low-cost rehabilitation robot and I am open to industry partnerships.', help: 'Write 3 to 6 sentences: who you are, what you work on, and what you are looking for. Use an empty line between paragraphs.' }),
    F('research_interests', 'Research focus', 'tags', { full: true, maxItems: 20, itemMax: 80, placeholder: 'Type a topic and press Enter', suggestions: [...new Set([...E.areas, ...SUGGEST.interests])], help: 'Up to 20 topics. Visitors can filter the Experts page by them.' }),
  ];
  return { body: formHtml(fields, E.p), save: () => saveForm(fields, (v) => v) };
}

async function squareJpeg(file, size = 800) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const sx = (bmp.width - s) / 2;
  const sy = bmp.height > bmp.width ? (bmp.height - s) * 0.3 : (bmp.height - s) / 2; // portraits: keep the face
  const out = Math.min(size, s);
  const c = document.createElement('canvas');
  c.width = out;
  c.height = out;
  c.getContext('2d').drawImage(bmp, sx, sy, s, s, 0, 0, out, out);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the picture.'))), 'image/jpeg', 0.88));
}
function secPhoto() {
  const p = E.p;
  const cvField = [F('cv_url', 'Or link to your CV', 'url', { full: true, allowLocal: true, placeholder: 'https://drive.google.com/…/cv.pdf', help: 'Use this if your CV lives somewhere else. Uploading a PDF above fills it in for you.' })];
  const upload = async (form, okMessage) => {
    try {
      const r = await api(`me/${qs()}`, { method: 'PATCH', form });
      E.p = { ...E.p, ...r.profile };
      afterChange();
      drawSection();
      toast(okMessage);
    } catch (e) {
      toast(e.fields ? Object.values(mapErrors(e.fields)).join(' ') : e.message, { tone: 'err' });
    }
  };
  return {
    body: `<div class="photo-box">${photo(p, 'pv')}<div class="ctl"><b>Profile photo</b><span class="help">A clear, recent photo of your face. JPG, PNG or WebP. It is cropped to a square and made smaller before it is uploaded.</span>
        <div class="chips"><label class="btn btn-red btn-sm">${icon('upload')}${p.image_url ? 'Change photo' : 'Upload photo'}<input type="file" accept="image/jpeg,image/png,image/webp" id="photoIn" class="sr"></label>${p.image_url ? `<button type="button" class="btn btn-line btn-sm" id="photoDel">${icon('trash')}Remove</button>` : ''}</div></div></div>
      <h3 class="sub">CV</h3>
      <div class="file-row"><div class="ic red">${icon('file')}</div><div class="grow">${safeUrl(p.cv_url) ? `<b>Your CV</b><small><a href="${esc(safeUrl(p.cv_url))}" target="_blank" rel="noopener" style="color:var(--red-d)">Open the current CV</a></small>` : '<b>No CV yet</b><small>Upload a PDF of up to 10 MB, or paste a link below.</small>'}</div>
        <label class="btn btn-line btn-sm">${icon('upload')}Upload PDF<input type="file" accept="application/pdf" id="cvIn" class="sr"></label>${p.cv_url ? `<button type="button" class="btn btn-text btn-sm" id="cvDel">${icon('trash')}Remove</button>` : ''}</div>
      <div style="margin-top:14px">${formHtml(cvField, p)}</div>`,
    save: () => saveForm(cvField, (v) => v),
    mount: (root) => {
      root.querySelector('#photoIn').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast('Use a JPG, PNG or WebP picture.', { tone: 'err' });
        if (file.size > 20 * 1024 * 1024) return toast('That picture is too large. Use one under 20 MB.', { tone: 'err' });
        let blob;
        try {
          blob = await squareJpeg(file);
        } catch {
          return toast('Could not read that picture. Try another one.', { tone: 'err' });
        }
        const form = new FormData();
        form.append('image', blob, 'photo.jpg');
        await upload(form, 'Photo updated.');
      };
      root.querySelector('#cvIn').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.type !== 'application/pdf') return toast('Upload the CV as a PDF file.', { tone: 'err' });
        if (file.size > 10 * 1024 * 1024) return toast('Use a PDF under 10 MB.', { tone: 'err' });
        const form = new FormData();
        form.append('cv', file, 'cv.pdf');
        await upload(form, 'CV uploaded.');
      };
      root.querySelector('#photoDel')?.addEventListener('click', async () => {
        if (!(await ask('Remove your photo?', 'Your initials are shown instead until you upload a new one.', { ok: 'Remove photo', danger: true }))) return;
        try {
          const r = await api(`me/${qs()}`, { method: 'DELETE' });
          E.p = { ...E.p, ...r.profile };
          afterChange();
          drawSection();
          toast('Photo removed.');
        } catch (err) {
          toast(err.message, { tone: 'err' });
        }
      });
      root.querySelector('#cvDel')?.addEventListener('click', async () => {
        const before = E.p.cv_url;
        try {
          await patchProfile({ cv_url: '' });
          afterChange();
          drawSection();
          toast('CV removed.', { undo: async () => { await patchProfile({ cv_url: before }); afterChange(); drawSection(); } });
        } catch (err) {
          toast(err.message, { tone: 'err' });
        }
      });
    },
  };
}

/* ---------- Education & experience ---------- */
function secEducation() {
  const list = new ListEditor({
    key: 'education', ...collection('education'), fields: EDUCATION, noun: 'degree', addLabel: 'Add a degree',
    empty: ['No education yet.', ' Start with your highest degree.'],
    title: (e) => `${DEGREES[e.degree] || e.degree || 'Degree'} in ${e.field_of_study}`,
    summary: (e) => `<b>${esc(DEGREES[e.degree] || e.degree || 'Degree')}${e.field_of_study ? ` in ${esc(e.field_of_study)}` : ''}</b><div class="sub">${esc(e.institution || '')}</div>
      <div class="meta">${e.year ? `<span>${icon('cal')}${esc(e.year)}</span>` : ''}${e.is_current ? '<span class="chip blue">Studying now</span>' : ''}${e.cgpa ? `<span class="chip green">CGPA ${esc(e.cgpa)}</span>` : ''}${e.location ? `<span>${icon('pin')}${esc(e.location)}</span>` : ''}</div>`,
    toForm: (e) => ({
      ...e,
      end_year: e.end_year ?? (e.is_current ? '' : Number(String(e.year || '').match(/(\d{4})\s*$/)?.[1]) || ''),
      start_year: e.start_year ?? (Number(String(e.year || '').match(/^(\d{4})\s*[–-]/)?.[1]) || ''),
    }),
    check: EDU_CHECK,
  });
  return { body: list.html(), lists: [list] };
}

function expToForm(e) {
  if (e.start) return e;
  const { from, to } = rangeOf(e);
  const current = /present|current/i.test(e.duration || '');
  return { ...e, start: ym(from), end: current ? '' : ym(to), is_current: current, employment_type: employmentType(e), sector: e.sector || sectorOf(e), country: countryOf(e) };
}
function secExperience() {
  const exp = E.p.experience || [];
  const t = experienceTotals(exp);
  const untyped = exp.filter((e) => !e.employment_type).length;
  const undated = exp.filter((e) => !e.start).length;
  const boxes = [['Total', t.total], ['Full-time', t.full], ['Part-time', t.part], ['Academic & research', t.academic], ['Industry', t.industry]].filter((x) => x[1]);
  const countries = Object.entries(t.countries).sort((a, b) => b[1] - a[1]);
  const list = new ListEditor({
    key: 'experience', ...collection('experience'), fields: EXPERIENCE, noun: 'job', addLabel: 'Add a job',
    empty: ['No jobs yet.', ' Add your current job first, then the earlier ones.'],
    defaults: { employment_type: 'Full-time' },
    title: (e) => `${e.position}, ${e.institution}`,
    summary: (e) => {
      const type = employmentType(e);
      const m = monthsOf(e);
      const sector = sectorOf(e);
      const when = e.start ? `${fmtYm(e.start)} – ${e.is_current ? 'Present' : fmtYm(e.end)}` : e.duration;
      return `<b>${esc(e.position)}</b><div class="sub">${esc([e.institution, e.department].filter(Boolean).join(' · '))}</div>
        <div class="meta">${when ? `<span>${icon('cal')}${esc(when)}</span>` : ''}${m ? `<span class="chip gray">${fmtMonths(m)}</span>` : ''}${type ? `<span class="chip ${type === 'Part-time' ? 'amber' : 'green'}">${esc(type)}</span>` : ''}<span class="chip ${isAcademic(e) ? 'blue' : 'amber'}">${esc(SECTORS[sector] || sector)}</span>${countryOf(e) ? `<span>${icon('pin')}${esc(countryOf(e))}</span>` : ''}</div>
        ${!e.employment_type || !e.start ? `<div class="warn">${icon('alert')}To confirm: ${[!e.employment_type && (type ? `${esc(type.toLowerCase())} (guessed from the title)` : 'full-time or part-time'), !e.start && 'the exact months'].filter(Boolean).join(' and ')}. Edit to check.</div>` : ''}`;
    },
    toForm: expToForm,
    check: EXP_CHECK,
  });
  return {
    body: `${boxes.length ? `<div class="split">${boxes.map(([l, m]) => `<div class="box"><b>${fmtMonths(m)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
      ${countries.length ? `<p class="help" style="margin:-6px 0 14px">${icon('globe')} By country: ${countries.map(([c, m]) => `<b>${esc(c)}</b> ${fmtMonths(m)}`).join(' · ')}</p>` : ''}
      ${untyped || undated ? `<div class="notice">${icon('alert')}<div>${untyped ? `${untyped} job${untyped > 1 ? 's are' : ' is'} not marked full-time or part-time. ` : ''}${undated ? `${undated} job${undated > 1 ? 's have' : ' has'} dates only as text. ` : ''}Open them and confirm, so your years are counted correctly.</div></div>` : ''}
      ${list.html()}`,
    lists: [list],
  };
}

/* ---------- Teaching ---------- */
function secTeaching() {
  const acadM = (E.p.experience || []).filter((e) => sectorOf(e) === 'academic').reduce((s, e) => s + monthsOf(e), 0);
  const fields = [
    F('faculty', 'Faculty', 'text', { max: 160, placeholder: 'Faculty of Engineering' }),
    F('since_year', 'Teaching since', 'number', { min: 1950, maxv: 2100, placeholder: '2013', help: acadM ? `Your academic jobs add up to ${fmtMonths(acadM)} of teaching; that is what your profile shows.` : 'Used when your jobs have no dates.' }),
    F('skills', 'Teaching skills', 'tags', { full: true, maxItems: 30, placeholder: 'Type a skill and press Enter', suggestions: SUGGEST.teachingSkills }),
    F('note', 'Notes on teaching and supervision', 'textarea', { full: true, max: 2000, rows: 3, optional: true, placeholder: 'Supervised 24 BSc thesis groups over 8 semesters and 6 MSc theses; co-supervising 1 PhD student.' }),
  ];
  const teachList = (key) => jsonList(() => E.p.teaching?.[key] || [], (list) => ({ teaching: { ...(E.p.teaching || {}), [key]: list } }));
  const subjects = new ListEditor({
    key: 'subjects', ...teachList('subjects'), fields: SUBJECT, noun: 'subject', addLabel: 'Add a subject',
    empty: ['No subjects yet.', ' Add the courses you teach or have taught.'], title: (s) => s.title,
    summary: (s) => `<b>${esc(s.title)}${s.code ? ` <span style="font-weight:500;color:var(--muted)">${esc(s.code)}</span>` : ''}</b><div class="meta">${s.level ? `<span class="chip blue">${esc(s.level)}</span>` : ''}${s.times ? `<span class="chip gray">Taught ${esc(s.times)} time${s.times > 1 ? 's' : ''}</span>` : ''}${s.institution ? `<span>${icon('building')}${esc(s.institution)}</span>` : ''}</div>`,
  });
  const supervision = new ListEditor({
    key: 'supervision', ...teachList('supervision'), fields: SUPERVISION, noun: 'supervision level', addLabel: 'Add supervision numbers',
    empty: ['No supervision yet.', ' Add how many students you supervised at each level, for example BSc theses.'], title: (s) => s.level,
    summary: (s) => `<b>${esc(s.level)}</b><div class="meta"><span class="chip green">${Number(s.completed) || 0} completed</span>${Number(s.ongoing) ? `<span class="chip amber">${Number(s.ongoing)} ongoing</span>` : ''}</div>`,
    check: SUP_CHECK,
  });
  return {
    body: `${formHtml(fields, E.p.teaching || {})}
      <h3 class="sub" style="margin-top:26px">Subjects taught <small>· saved as soon as you add or change one</small></h3>${subjects.html()}
      <h3 class="sub">Supervision by level <small>· saved as soon as you add or change one</small></h3>${supervision.html()}`,
    lists: [subjects, supervision],
    save: () => saveForm(fields, (v) => ({ teaching: { ...(E.p.teaching || {}), ...v } })),
  };
}

/* ---------- Industry ---------- */
function secIndustry() {
  const indM = (E.p.experience || []).filter((e) => !isAcademic(e)).reduce((s, e) => s + monthsOf(e), 0);
  const fields = [F('industry_domains', 'Industries you work with', 'tags', { full: true, maxItems: 20, placeholder: 'Type an industry and press Enter', suggestions: SUGGEST.domains })];
  const apps = new ListEditor({
    key: 'apps', ...jsonList(() => E.p.industry_applications, (list) => ({ industry_applications: list })), fields: APPLICATION, noun: 'application', addLabel: 'Add an application',
    empty: ['No applications yet.', ' Add products, deployments or industry projects that use your work.'], title: (a) => a.title,
    summary: (a) => `<b>${esc(a.title)}</b>${a.organization || a.role ? `<div class="sub">${esc([a.organization, a.role].filter(Boolean).join(' · '))}</div>` : ''}<div class="meta">${a.year ? `<span>${icon('cal')}${esc(a.year)}</span>` : ''}${a.link ? `<span>${icon('link')}Link</span>` : ''}</div>${a.description ? `<div class="sub" style="color:var(--muted);margin-top:6px">${esc(short(a.description, 160))}</div>` : ''}`,
  });
  return {
    body: `${indM ? `<div class="split"><div class="box"><b>${fmtMonths(indM)}</b><span>Industry experience, from your jobs</span></div></div>` : `<p class="help" style="margin:0 0 14px">${icon('info')} Industry years come from the jobs you mark as industry under <a href="${secHref('experience')}" style="color:var(--red-d)">Experience</a>.</p>`}
      ${formHtml(fields, E.p)}
      <h3 class="sub" style="margin-top:26px">Real-world applications &amp; impact <small>· saved as soon as you add or change one</small></h3>${apps.html()}`,
    lists: [apps],
    save: () => saveForm(fields, (v) => v),
  };
}

/* ---------- Skills & languages ---------- */
function secSkills() {
  const groups = new ListEditor({
    key: 'skills',
    ...jsonList(() => splitSkills(E.p.skills).map(([group, items]) => ({ group, items })), (list) => ({ skills: joinSkills(list.map((x) => [x.group, x.items])) })),
    fields: SKILL_GROUP, noun: 'skill group', addLabel: 'Add a skill group',
    empty: ['No skills yet.', ' Group them, for example Programming: Python, C++.'], title: (g) => g.group,
    summary: (g) => `<b>${esc(g.group)}</b><div class="meta">${g.items.map((s) => `<span class="chip gray">${esc(s)}</span>`).join('')}</div>`,
    check: SKILL_CHECK,
  });
  const langs = new ListEditor({
    key: 'languages',
    ...jsonList(() => (E.p.languages || []).map(parseLanguage), (list) => ({ languages: list.map(formatLanguage) })),
    fields: LANGUAGE, noun: 'language', addLabel: 'Add a language',
    empty: ['No languages yet.', ' Add the languages you speak and how well.'], title: (l) => l.name,
    toForm: (l) => ({ ...l, level: LANG_LEVELS.includes(l.level) ? l.level : '' }),
    summary: (l) => `<b>${esc(l.name)}</b><div class="meta"><span class="chip ${l.level === 'Native' || l.level === 'Fluent' ? 'green' : 'gray'}">${esc(l.level || 'Level not set')}</span></div>`,
    check: LANG_CHECK,
  });
  return {
    body: `<h3 class="sub">Technical skills</h3>${groups.html()}<h3 class="sub" style="margin-top:26px">Languages</h3>${langs.html()}`,
    lists: [groups, langs],
  };
}

/* ---------- Publications ---------- */
function parseBibtex(text) {
  const m = String(text).match(/@(\w+)\s*\{\s*[^,]*,([\s\S]*)\}\s*$/);
  if (!m) return null;
  const body = m[2];
  const f = {};
  let i = 0;
  while (i < body.length) {
    const km = /\s*([A-Za-z_-]+)\s*=\s*/y;
    km.lastIndex = i;
    const k = km.exec(body);
    if (!k) break;
    i = km.lastIndex;
    let val = '';
    if (body[i] === '{') {
      let depth = 0;
      let j = i;
      for (; j < body.length; j++) {
        if (body[j] === '{') depth++;
        else if (body[j] === '}' && --depth === 0) break;
      }
      val = body.slice(i + 1, j);
      i = j + 1;
    } else if (body[i] === '"') {
      const j = body.indexOf('"', i + 1);
      val = body.slice(i + 1, j < 0 ? body.length : j);
      i = j < 0 ? body.length : j + 1;
    } else {
      const vm = /[^,}\s]+/y;
      vm.lastIndex = i;
      val = vm.exec(body)?.[0] || '';
      i = vm.lastIndex || i + 1;
    }
    f[k[1].toLowerCase()] = val.replace(/[{}]/g, '').replace(/\\&/g, '&').replace(/\s+/g, ' ').trim();
    const comma = body.indexOf(',', i);
    if (comma < 0) break;
    i = comma + 1;
  }
  const kinds = { article: 'journal-article', inproceedings: 'conference-paper', conference: 'conference-paper', incollection: 'book-chapter', inbook: 'book-chapter', book: 'book', phdthesis: 'thesis', mastersthesis: 'thesis', techreport: 'report', unpublished: 'preprint', patent: 'patent' };
  const authors = (f.author || '').split(/\s+and\s+/i).map((a) => {
    const [last, first] = a.split(',').map((s) => s.trim());
    return first ? `${first} ${last}` : a.trim();
  }).filter(Boolean);
  const monthIdx = MONTHS.findIndex((x) => x.slice(0, 3).toLowerCase() === String(f.month || '').slice(0, 3).toLowerCase());
  return {
    type: kinds[m[1].toLowerCase()] || 'other', title: f.title || '', author_names: authors,
    journal: f.journal || f.booktitle || '', publisher: f.publisher || '', year: Number(f.year) || '',
    month: monthIdx >= 0 ? String(monthIdx + 1) : /^\d{1,2}$/.test(f.month || '') ? String(Number(f.month)) : '',
    volume: f.volume || '', issue: f.number || f.issue || '', pages: (f.pages || '').replace(/-{2,}/g, '–'),
    doi: f.doi || '', isbn: f.isbn || '', issn: f.issn || '', external_url: /^https?:\/\//.test(f.url || '') ? f.url : '',
    abstract: f.abstract || '', keywords: (f.keywords || '').split(/[,;]\s*/).filter(Boolean).slice(0, 30),
  };
}
function secPublications() {
  const pubs = E.pubs;
  const live = pubs.filter((x) => x.approval_status === 'approved' && !x.hidden).length;
  const pending = pubs.filter((x) => x.approval_status === 'pending').length;
  const { single, first } = authorship(pubs, E.p);
  const admin = E.user.is_superuser;
  const list = new ListEditor({
    key: 'pubs', ...publications(), fields: PUBLICATION, noun: 'publication', addLabel: 'Add a publication', addOnTop: true,
    searchable: true, pageSize: 10, searchLabel: 'Search your publications', note: `${pubs.length} in total`,
    empty: ['No publications yet.', ' Add them one by one, or paste a BibTeX entry.'], defaults: { type: 'journal-article', is_peer_reviewed: true },
    addedNote: admin ? '' : 'A QRARG admin will check it before it goes public.',
    title: (x) => x.title,
    text: (x) => [x.title, x.journal, x.publisher, x.year, ...(x.author_names || [])].join(' '),
    locked: (x) => (x.can_edit ? null : 'Added by QRARG. Ask an admin to change it, or hide it from your profile.'),
    summary: (x) => {
      const st = x.approval_status || 'approved';
      const a = x.author_names || [];
      return `<b>${esc(x.title)}</b><div class="sub">${esc([x.journal || x.publisher, x.year].filter(Boolean).join(' · '))}</div>
        <div class="meta"><span class="status ${esc(st)}">${icon(st === 'approved' ? 'check' : st === 'pending' ? 'clock' : 'alert')}${esc(x.approval_status_display || st)}</span><span class="chip gray">${esc(PUB_TYPES[typeKey(x.type)] || x.type)}</span>${a.length === 1 ? '<span class="chip violet">Single author</span>' : ''}${x.citations ? `<span class="chip">${esc(x.citations)} citations</span>` : ''}${x.quartile ? `<span class="chip green">${esc(x.quartile)}</span>` : ''}${x.source === 'qrarg' ? '<span class="chip line">Added by QRARG</span>' : ''}${x.hidden ? `<span class="chip gray">${icon('eyeOff')}Hidden from your profile</span>` : ''}</div>
        ${st === 'rejected' && x.moderation_note ? `<div class="warn">${icon('alert')}Admin note: ${esc(x.moderation_note)}</div>` : ''}`;
    },
    extraActions: (x) => (x.approval_status === 'approved' ? `<button type="button" class="icon-btn" data-le="hide" aria-label="${x.hidden ? 'Show on' : 'Hide from'} your profile: ${esc(short(x.title, 60))}" title="${x.hidden ? 'Show on your profile' : 'Hide from your profile'}">${icon(x.hidden ? 'eye' : 'eyeOff')}</button>` : ''),
    onAction: async (act, x) => {
      if (act !== 'hide') return;
      const hidden = new Set(E.p.hidden_publications || []);
      if (hidden.has(x.id)) hidden.delete(x.id);
      else hidden.add(x.id);
      try {
        await patchProfile({ hidden_publications: [...hidden] });
        E.pubs = E.pubs.map((p) => (p.id === x.id ? { ...p, hidden: hidden.has(x.id) } : p));
        afterChange();
        drawSection();
        toast(hidden.has(x.id) ? 'Hidden from your profile.' : 'Shown on your profile again.');
      } catch (e) {
        toast(e.message, { tone: 'err' });
      }
    },
    fromForm: pubFromForm,
    toForm: (x) => ({ ...x, month: x.month ? String(x.month) : '' }),
    check: PUB_CHECK,
    formTop: () => `<details class="bibtex"><summary>${icon('quote')}Paste a BibTeX entry to fill the form</summary>
      <textarea id="bibIn" placeholder="@article{rahman2024,&#10;  title = {Quantum-inspired path planning},&#10;  author = {Rahman, A. and Hossain, B.},&#10;  journal = {IEEE Access}, year = {2024}, doi = {10.1109/ACCESS.2024.1234567}&#10;}" aria-label="BibTeX entry"></textarea>
      <div class="chips" style="margin-top:8px;align-items:center"><button type="button" class="btn btn-red btn-sm" id="bibGo">${icon('check')}Fill the form</button><span class="help">On Google Scholar, click “Cite” under a paper, then “BibTeX”.</span></div></details>`,
    onForm: (form) => {
      form.querySelector('#bibGo')?.addEventListener('click', () => {
        const parsed = parseBibtex(form.querySelector('#bibIn').value);
        if (!parsed?.title) return toast('That does not look like a BibTeX entry.', { tone: 'err' });
        list.prefill = parsed;
        list.open = 'new';
        list.refresh(true);
        toast('Form filled from BibTeX. Check it, then press Add.');
      });
    },
  });
  return {
    body: `${admin ? '' : `<div class="notice blue">${icon('info')}<div>Publications you add are checked by a QRARG admin before they appear on the site. Ones that QRARG added for you are locked: you can hide them from your profile, or ask an admin to correct them.</div></div>`}
      <div class="split"><div class="box"><b>${pubs.length}</b><span>Total</span></div><div class="box"><b>${live}</b><span>Live on your profile</span></div>${pending ? `<div class="box"><b>${pending}</b><span>Awaiting review</span></div>` : ''}<div class="box"><b>${single}</b><span>Single author</span></div><div class="box"><b>${first}</b><span>First author</span></div></div>
      ${list.html()}`,
    lists: [list],
  };
}

/* ---------- Achievements, training, custom sections ---------- */
function secAchievements() {
  const list = new ListEditor({
    key: 'achievements', ...jsonList(() => E.p.achievements, (l) => ({ achievements: l })), fields: ACHIEVEMENT, noun: 'achievement', addLabel: 'Add an achievement',
    empty: ['No achievements yet.', ' Add awards, honours, scholarships or grants.'], title: (a) => a.title,
    summary: (a) => `<b>${esc(a.title)}</b>${a.organization ? `<div class="sub">${esc(a.organization)}</div>` : ''}<div class="meta">${a.year ? `<span>${icon('cal')}${esc(a.year)}</span>` : ''}${a.level ? `<span class="chip amber">${esc(a.level)}</span>` : ''}</div>`,
  });
  return { body: list.html(), lists: [list] };
}
function secTraining() {
  const trainings = new ListEditor({
    key: 'trainings', ...jsonList(() => E.p.trainings, (l) => ({ trainings: l })), fields: TRAINING, noun: 'course', addLabel: 'Add a course or training',
    empty: ['No courses yet.', ' Add short courses, workshops and trainings you completed.'], title: (c) => c.title,
    summary: (c) => `<b>${esc(c.title)}</b>${c.provider ? `<div class="sub">${esc(c.provider)}</div>` : ''}<div class="meta">${c.type ? `<span class="chip violet">${esc(c.type)}</span>` : ''}${c.year ? `<span>${icon('cal')}${esc(c.year)}</span>` : ''}${c.duration ? `<span>${icon('clock')}${esc(c.duration)}</span>` : ''}</div>`,
  });
  const memberships = new ListEditor({
    key: 'certs', ...jsonList(() => (E.p.certifications || []).map((title) => ({ title })), (l) => ({ certifications: l.map((x) => x.title) })),
    fields: MEMBERSHIP, noun: 'membership', addLabel: 'Add a certification or membership',
    empty: ['None yet.', ' Add memberships of professional bodies and certifications.'], title: (c) => c.title,
    summary: (c) => `<b>${esc(c.title)}</b>`,
  });
  return {
    body: `<h3 class="sub">Short courses &amp; training</h3>${trainings.html()}<h3 class="sub" style="margin-top:26px">Certifications &amp; memberships</h3>${memberships.html()}`,
    lists: [trainings, memberships],
  };
}
function secCustom() {
  const sections = E.p.custom_sections || [];
  const saveSections = async (next, message, undoTo) => {
    try {
      await patchProfile({ custom_sections: next });
      afterChange();
      drawSection();
      toast(message, undoTo ? { undo: async () => { await patchProfile({ custom_sections: undoTo }); afterChange(); drawSection(); } } : {});
    } catch (e) {
      toast(e.fields ? Object.values(mapErrors(e.fields)).join(' ') : e.message, { tone: 'err' });
    }
  };
  const lists = sections.map((s) => new ListEditor({
    key: `custom-${s.id}`,
    ...jsonList(() => (E.p.custom_sections || []).find((x) => x.id === s.id)?.items || [], (items) => ({ custom_sections: E.p.custom_sections.map((x) => (x.id === s.id ? { ...x, items } : x)) })),
    fields: CUSTOM_ITEM, noun: 'entry', addLabel: `Add to “${short(s.title, 30)}”`, empty: ['Nothing here yet.', ' Sections without entries are not shown on your profile.'], title: (x) => x.title,
    summary: (x) => `<b>${esc(x.title)}</b>${x.subtitle ? `<div class="sub">${esc(x.subtitle)}</div>` : ''}<div class="meta">${x.date ? `<span>${icon('cal')}${esc(x.date)}</span>` : ''}${x.link ? `<span>${icon('link')}Link</span>` : ''}</div>`,
  }));
  const used = new Set(sections.map((s) => s.title.toLowerCase()));
  return {
    body: `<p class="help" style="margin:0 0 14px">Make your own sections for anything the standard ones don’t cover. Each one appears on your profile as its own block, once it has an entry.</p>
      ${sections.map((s, i) => `<div class="custom-sec" data-sid="${esc(s.id)}"><div class="hd">${icon('grid')}<b>${esc(s.title)}</b>
        <button type="button" class="icon-btn" data-cs="rename" aria-label="Rename ${esc(s.title)}" title="Rename">${icon('edit')}</button>
        <button type="button" class="icon-btn" data-cs="up"${i === 0 ? ' disabled' : ''} aria-label="Move ${esc(s.title)} up" title="Move up">${icon('up')}</button>
        <button type="button" class="icon-btn" data-cs="down"${i === sections.length - 1 ? ' disabled' : ''} aria-label="Move ${esc(s.title)} down" title="Move down">${icon('down')}</button>
        <button type="button" class="icon-btn danger" data-cs="del" aria-label="Delete section ${esc(s.title)}" title="Delete section">${icon('trash')}</button></div>${lists[i].html()}</div>`).join('')}
      ${sections.length < 10 ? `<div class="le-form" style="margin-top:6px"><h4>${icon('plus')}Add a section</h4>
        <form id="csAdd" class="with-btn" novalidate><div class="fld"><input type="text" id="csTitle" maxlength="80" placeholder="Section name, for example Patents" aria-label="New section name"></div><button type="submit" class="btn btn-red btn-sm">${icon('plus')}Add section</button></form>
        <div class="sugg" style="margin-top:10px">${SUGGEST.customSections.filter((x) => !used.has(x.toLowerCase())).map((x) => `<button type="button" data-cs-new="${esc(x)}">${icon('plus')}${esc(x)}</button>`).join('')}</div></div>` : '<p class="help">You have the maximum of 10 sections.</p>'}`,
    lists,
    mount: (root) => {
      const add = (title) => {
        const t = title.trim();
        if (!t) return toast('Give the section a name.', { tone: 'err' });
        if (used.has(t.toLowerCase())) return toast('You already have a section with that name.', { tone: 'err' });
        saveSections([...sections, { title: t, items: [] }], `Section “${t}” added. Add its first entry below.`);
      };
      root.querySelector('#csAdd')?.addEventListener('submit', (e) => {
        e.preventDefault();
        add(root.querySelector('#csTitle').value);
      });
      root.querySelectorAll('[data-cs-new]').forEach((b) => { b.onclick = () => add(b.dataset.csNew); });
      root.querySelectorAll('[data-cs]').forEach((b) => {
        b.onclick = () => {
          const box = b.closest('[data-sid]');
          const i = sections.findIndex((s) => s.id === box.dataset.sid);
          const act = b.dataset.cs;
          if (act === 'del') return saveSections(sections.filter((_, k) => k !== i), `Deleted “${short(sections[i].title, 40)}”.`, sections);
          if (act === 'up' || act === 'down') {
            const next = [...sections];
            const j = act === 'up' ? i - 1 : i + 1;
            [next[i], next[j]] = [next[j], next[i]];
            return saveSections(next, 'Order saved.');
          }
          const hd = box.querySelector('.hd');
          hd.innerHTML = `<form class="with-btn" style="flex:1" novalidate><div class="fld"><input type="text" maxlength="80" value="${esc(sections[i].title)}" aria-label="Section name"></div><button type="submit" class="btn btn-red btn-sm">${icon('check')}Save</button><button type="button" class="btn btn-text btn-sm" data-cancel>Cancel</button></form>`;
          const input = hd.querySelector('input');
          input.focus();
          input.select();
          hd.querySelector('[data-cancel]').onclick = () => drawSection();
          hd.querySelector('form').onsubmit = (e) => {
            e.preventDefault();
            const t = input.value.trim();
            if (!t) return toast('Give the section a name.', { tone: 'err' });
            saveSections(sections.map((s, k) => (k === i ? { ...s, title: t } : s)), 'Section renamed.');
          };
        };
      });
    },
  };
}

/* ---------- Privacy ---------- */
const PRIVACY_ROWS = [
  ['email', 'Email address'], ['phone', 'Phone number', 'Signed-in members only, unless you change it'], ['cv', 'CV'], ['personal', 'Nationality'],
  ['education', 'Education'], ['experience', 'Experience'], ['teaching', 'Teaching & supervision'], ['industry', 'Industry & applications'],
  ['skills', 'Skills & languages'], ['training', 'Courses, training & memberships'], ['achievements', 'Achievements & awards'], ['custom', 'Your own sections'],
];
const LEVELS = [['public', 'Everyone'], ['members', 'Signed-in members only'], ['private', 'Only me and QRARG admins']];
function secPrivacy() {
  const pv = E.p.privacy || {};
  return {
    body: `<div class="notice blue">${icon('info')}<div>Once your profile is on the Experts page, your name, photo, position, biography, research focus and publications are always public: they are what that page is for. Privacy choices apply as soon as you save them, without publishing.</div></div>
      <form id="secForm" novalidate><table class="privacy-table"><tbody>${PRIVACY_ROWS.map(([k, label, hint]) => `<tr><td><label for="pv-${k}">${esc(label)}</label>${hint ? `<small>${esc(hint)}</small>` : ''}</td><td style="text-align:right"><select id="pv-${k}" name="${k}">${LEVELS.map(([v, l]) => `<option value="${v}"${(pv[k] || (k === 'phone' ? 'members' : 'public')) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></form>`,
    save: async () => {
      const form = document.getElementById('secForm');
      const privacy = Object.fromEntries(PRIVACY_ROWS.map(([k]) => [k, form.querySelector(`[name="${k}"]`).value]));
      await saving(async () => {
        try {
          await patchProfile({ privacy });
          clean('form');
          afterChange();
          drawSection();
          toast('Privacy settings saved.');
        } catch (e) {
          toast(e.message, { tone: 'err' });
        }
      });
    },
  };
}

/* ---------- Import & export ---------- */
const PROFILE_KEYS = ['profile_type', 'title', 'first_name', 'last_name', 'designation', 'professional_title', 'department', 'institution', 'university', 'location', 'nationality', 'phone', 'email', 'bio', 'expertise', 'research_interests', 'skills', 'languages', 'certifications', 'linkedin_url', 'google_scholar_url', 'researchgate_url', 'scopus_url', 'github_url', 'facebook_url', 'twitter_url', 'website_url', 'orcid_id', 'teaching', 'industry_applications', 'industry_domains', 'achievements', 'trainings', 'custom_sections', 'privacy'];
const EDU_KEYS = ['degree', 'field_of_study', 'institution', 'location', 'start_year', 'end_year', 'is_current', 'year', 'cgpa', 'dissertation_title', 'supervisor_name', 'details'];
const EXP_KEYS = ['position', 'institution', 'department', 'city', 'country', 'sector', 'employment_type', 'start', 'end', 'is_current', 'duration', 'details'];
const eduKey = (e) => `${e.degree}|${e.field_of_study}|${e.institution}`.toLowerCase();
const expKey = (e) => `${e.position}|${e.institution}|${e.start || e.duration}`.toLowerCase();
function secData() {
  return {
    body: `<h3 class="sub">Export</h3><p class="help" style="margin:0 0 10px">Download everything in this profile as a file, to keep as a backup or to move to another QRARG account.</p>
      <div class="chips"><button type="button" class="btn btn-line btn-sm" id="expJson">${icon('download')}Download profile (JSON)</button><a class="btn btn-line btn-sm" href="#/p/${encodeURIComponent(E.p.slug)}">${icon('print')}Open the profile to print or save as PDF</a></div>
      <h3 class="sub" style="margin-top:26px">Import</h3><p class="help" style="margin:0 0 10px">Bring details in from a profile file downloaded here. You see what will change before anything is saved. Entries you already have are skipped. To bring them in from your CV instead, use <a href="${secHref('cv')}" style="color:var(--red-d)">Fill from your CV</a>.</p>
      <label class="btn btn-line btn-sm">${icon('upload')}Choose a profile file<input type="file" accept="application/json,.json" id="impIn" class="sr"></label>
      <div id="impPreview" style="margin-top:14px"></div>`,
    footNote: 'Import asks before it saves anything.',
    mount: (root) => {
      root.querySelector('#expJson').onclick = () => {
        const strip = (list, keys) => (list || []).map((x) => pick(x, keys));
        const data = {
          format: 'qrarg-profile', version: 1, exported_at: new Date().toISOString(),
          profile: pick(E.p, PROFILE_KEYS),
          education: strip(E.p.education, EDU_KEYS), experience: strip(E.p.experience, EXP_KEYS),
          publications: strip(E.pubs, PUB_KEYS),
        };
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        a.download = `qrarg-profile-${E.p.slug}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        toast('Profile downloaded.');
      };
      root.querySelector('#impIn').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) return toast('That file is too large for a profile.', { tone: 'err' });
        let data;
        try {
          data = JSON.parse(await file.text());
        } catch {
          return toast('That file is not valid JSON.', { tone: 'err' });
        }
        if (data?.format !== 'qrarg-profile') return toast('That is not a QRARG profile file.', { tone: 'err' });
        const prof = pick(data.profile || {}, PROFILE_KEYS.filter((k) => k !== 'profile_type' || !E.p.category_assigned));
        const changed = Object.keys(prof).filter((k) => JSON.stringify(prof[k]) !== JSON.stringify(E.p[k] ?? (Array.isArray(prof[k]) ? [] : '')));
        const have = { edu: new Set((E.p.education || []).map(eduKey)), exp: new Set((E.p.experience || []).map(expKey)), pub: new Set(E.pubs.map((x) => String(x.title).toLowerCase())) };
        const newEdu = (data.education || []).filter((x) => x && !have.edu.has(eduKey(x)));
        const newExp = (data.experience || []).filter((x) => x && !have.exp.has(expKey(x)));
        const newPub = (data.publications || []).filter((x) => x?.title && !have.pub.has(String(x.title).toLowerCase()));
        const box = root.querySelector('#impPreview');
        const row = (id, label, n, extra = '') => `<label class="check" style="display:flex"><input type="checkbox" data-imp="${id}"${n ? ' checked' : ' disabled'}>${esc(label)}${extra}</label>`;
        box.innerHTML = `<div class="le-form"><h4>${icon('upload')}Import from ${esc(file.name)}</h4>
          ${row('profile', `Profile details: ${changed.length ? changed.length + ' field' + (changed.length > 1 ? 's' : '') + ' will change' : 'nothing new'}`, changed.length, changed.length ? ` <span class="help">(${esc(changed.slice(0, 8).join(', ').replace(/_/g, ' '))}${changed.length > 8 ? '…' : ''})</span>` : '')}
          ${row('education', `Education: ${newEdu.length} new`, newEdu.length)}${row('experience', `Experience: ${newExp.length} new`, newExp.length)}
          ${row('publications', `Publications: ${newPub.length} new${newPub.length && !E.user.is_superuser ? ' (they will be checked by an admin)' : ''}`, newPub.length)}
          <div class="le-btns"><button type="button" class="btn btn-red btn-sm" id="impGo">${icon('check')}Import selected</button><button type="button" class="btn btn-text btn-sm" id="impCancel">Cancel</button></div></div>`;
        box.querySelector('#impCancel').onclick = () => { box.innerHTML = ''; e.target.value = ''; };
        box.querySelector('#impGo').onclick = async (ev) => {
          const on = (id) => box.querySelector(`[data-imp="${id}"]`)?.checked;
          ev.target.disabled = true;
          const failed = [];
          try {
            if (on('profile')) await patchProfile(pick(prof, changed));
            for (const x of on('education') ? newEdu : []) await api(`my-education/${qs()}`, { method: 'POST', body: pick(x, EDU_KEYS) }).catch(() => failed.push(x.field_of_study));
            for (const x of on('experience') ? newExp : []) await api(`my-experience/${qs()}`, { method: 'POST', body: pick(x, EXP_KEYS) }).catch(() => failed.push(x.position));
            for (const x of on('publications') ? newPub : []) await api(`my-publications/${qs()}`, { method: 'POST', body: pick(x, PUB_KEYS) }).catch(() => failed.push(short(x.title, 30)));
            E.p = await api(`me/${qs()}`);
            E.pubs = await api(`my-publications/${qs()}`);
            afterChange();
            drawSection();
            toast(failed.length ? `Imported, but ${failed.length} entr${failed.length > 1 ? 'ies were' : 'y was'} skipped: ${failed.slice(0, 3).join(', ')}.` : 'Import finished.', { tone: failed.length ? 'err' : 'ok' });
          } catch (err) {
            ev.target.disabled = false;
            toast(err.fields ? Object.entries(err.fields).map(([k, v]) => `${k}: ${[].concat(v).join(' ')}`).join(' ') : err.message, { tone: 'err' });
          }
        };
      };
    },
  };
}

/* ---------- Fill from your CV ---------- */
let CV = null; // the CV being reviewed: { key, name, file, R, rows, groups, attach, added }
let pendingCv = null; // read while creating a profile, reviewed as soon as the profile exists
const CV_ACCEPT = '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';
const isPdf = (file) => file?.type === 'application/pdf' || /\.pdf$/i.test(file?.name || '');
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sameText = (a, b) => !!norm(a) && norm(a) === norm(b);
const hasValue = (x) => x != null && x !== '' && x !== false && !(Array.isArray(x) && !x.length);
const nOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const andList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] || '');

const CV_PROFILE = [
  F('profile_type', 'Suggested category', 'select', { options: TYPE_IDS.map((id) => [id, TYPES[id].label]) }),
  ...PERSONAL.filter((f) => f.name !== 'university').map((f) => ({ ...f, help: '' })),
  F('bio', 'Biography', 'textarea', { full: true, max: 5000, rows: 5 }),
  ...LINKS.map((f) => ({ ...f, help: '' })),
];
const CV_PUB = PUBLICATION.filter((f) => ['type', 'year', 'title', 'author_names', 'journal', 'publisher', 'volume', 'issue', 'pages', 'doi', 'is_ongoing', 'is_peer_reviewed'].includes(f.name)).map((f) => ({ ...f, more: false, help: '' }));
const CV_GUESS = { months: 'Your CV gives only years here: check the start and end months.' };
const when = (v) => (v.start ? `${fmtYm(v.start)} – ${v.is_current ? 'Present' : v.end ? fmtYm(v.end) : '?'}` : v.duration || '');
const cal = (t) => (t ? `<span>${icon('cal')}${esc(t)}</span>` : '');
const CV_KINDS = {
  interests: { title: 'Research focus', icon: 'target', fields: [], name: (v) => v.title },
  education: {
    title: 'Education', icon: 'cap', fields: EDUCATION, check: EDU_CHECK, name: (v) => v.field_of_study || v.institution,
    sum: (v) => `<b>${esc(DEGREES[v.degree] || 'Degree not set')}${v.field_of_study ? ` in ${esc(v.field_of_study)}` : ''}</b><div class="sub">${esc([v.institution, v.location].filter(Boolean).join(', '))}</div>
      <div class="meta">${cal(v.is_current ? `${v.start_year || ''} – now` : [v.start_year, v.end_year].filter(Boolean).join(' – '))}${v.cgpa ? `<span class="chip green">${esc(v.cgpa)}</span>` : ''}${v.dissertation_title ? `<span>${icon('book')}${esc(short(v.dissertation_title, 70))}</span>` : ''}</div>`,
  },
  experience: {
    title: 'Experience', icon: 'brief', fields: EXPERIENCE, check: EXP_CHECK, name: (v) => v.position,
    sum: (v) => `<b>${esc(v.position || 'Position not set')}</b><div class="sub">${esc([v.institution, v.department].filter(Boolean).join(', '))}</div>
      <div class="meta">${cal(when(v))}${v.employment_type ? `<span class="chip ${v.employment_type === 'Part-time' ? 'amber' : 'green'}">${esc(v.employment_type)}</span>` : ''}${v.sector ? `<span class="chip ${['academic', 'research'].includes(v.sector) ? 'blue' : 'amber'}">${esc(SECTORS[v.sector] || v.sector)}</span>` : ''}${v.country ? `<span>${icon('pin')}${esc([v.city, v.country].filter(Boolean).join(', '))}</span>` : ''}</div>`,
  },
  publications: {
    title: 'Publications', icon: 'file', fields: CV_PUB, check: PUB_CHECK, name: (v) => v.title,
    sum: (v) => `<b>${esc(v.title)}</b>${v.author_names?.length ? `<div class="sub">${esc(short(v.author_names.join(', '), 150))}</div>` : ''}
      <div class="meta"><span class="chip gray">${esc(PUB_TYPES[v.type] || 'Type not set')}</span>${v.journal ? `<span>${icon('book')}${esc(short(v.journal, 70))}</span>` : ''}${v.year ? cal(String(v.year)) : v.is_ongoing ? '<span class="chip amber">Not published yet</span>' : ''}${v.doi ? `<span>${icon('link')}DOI</span>` : ''}</div>`,
  },
  subjects: {
    title: 'Subjects taught', icon: 'teach', fields: SUBJECT, name: (v) => v.title,
    sum: (v) => `<b>${esc(v.title)}${v.code ? ` <span class="code">${esc(v.code)}</span>` : ''}</b><div class="meta">${v.level ? `<span class="chip blue">${esc(v.level)}</span>` : ''}</div>`,
  },
  supervision: {
    title: 'Supervision', icon: 'users', fields: SUPERVISION, check: SUP_CHECK, name: (v) => v.level,
    sum: (v) => `<b>${esc(v.level)}</b><div class="meta"><span class="chip green">${esc(v.completed || 0)} completed</span>${v.ongoing ? `<span class="chip amber">${esc(v.ongoing)} ongoing</span>` : ''}</div>`,
  },
  skills: {
    title: 'Skills', icon: 'tool', fields: SKILL_GROUP, check: SKILL_CHECK, name: (v) => v.group,
    sum: (v) => `<b>${esc(v.group)}</b><div class="meta">${v.items.map((x) => `<span class="chip gray">${esc(x)}</span>`).join('')}</div>`,
  },
  languages: {
    title: 'Languages', icon: 'lang', fields: LANGUAGE, check: LANG_CHECK, name: (v) => v.name,
    sum: (v) => `<b>${esc(v.name)}</b><div class="meta"><span class="chip ${['Native', 'Fluent'].includes(v.level) ? 'green' : 'gray'}">${esc(v.level || 'Level not set')}</span></div>`,
  },
  achievements: {
    title: 'Achievements & awards', icon: 'award', fields: ACHIEVEMENT, name: (v) => v.title,
    sum: (v) => `<b>${esc(v.title)}</b>${v.organization ? `<div class="sub">${esc(v.organization)}</div>` : ''}<div class="meta">${cal(v.year)}${v.level ? `<span class="chip amber">${esc(v.level)}</span>` : ''}</div>`,
  },
  trainings: {
    title: 'Courses & training', icon: 'cert', fields: TRAINING, name: (v) => v.title,
    sum: (v) => `<b>${esc(v.title)}</b>${v.provider ? `<div class="sub">${esc(v.provider)}</div>` : ''}<div class="meta">${v.type ? `<span class="chip violet">${esc(v.type)}</span>` : ''}${cal(v.year)}${v.duration ? `<span>${icon('clock')}${esc(v.duration)}</span>` : ''}</div>`,
  },
  certifications: { title: 'Certifications & memberships', icon: 'cert', fields: MEMBERSHIP, name: (v) => v.title, sum: (v) => `<b>${esc(v.title)}</b>` },
  custom: {
    title: 'Other sections', icon: 'grid', fields: [F('section', 'Section', 'text', { required: true, max: 80, placeholder: 'Talks & keynotes' }), ...CUSTOM_ITEM], name: (v) => v.title,
    sum: (v) => `<b>${esc(v.title)}</b>${v.subtitle ? `<div class="sub">${esc(v.subtitle)}</div>` : ''}<div class="meta"><span class="chip line">${icon('grid')}${esc(v.section)}</span>${cal(v.date)}${v.link ? `<span>${icon('link')}Link</span>` : ''}</div>`,
  },
};
const cvErrors = (kind, v) => ({ ...validate(CV_KINDS[kind].fields, v), ...(CV_KINDS[kind].check?.(v) || {}) });

/** What the CV adds compared with the profile: changed profile fields (rows) and new entries (groups). Entries already on the profile start unticked. */
function cvReview(R) {
  const p = E.p;
  const rows = [];
  // The category is only suggested until QRARG assigns it; after that the CV cannot change it.
  const prof = { ...R.profile, ...(p.category_assigned ? {} : { profile_type: R.type }) };
  for (const f of CV_PROFILE) {
    const v = prof[f.name];
    const now = p[f.name];
    if (!hasValue(v) || (f.name === 'profile_type' ? now === v : sameText(v, now))) continue;
    rows.push({ name: f.name, value: v, now: hasValue(now) ? String(now) : '', on: !hasValue(now) });
  }
  const groups = [];
  const group = (kind, items) => { if (items.length) groups.push({ kind, items, all: false }); };
  const item = (v, dup = false, extra = {}) => ({ v, on: !dup && !extra.off, dup, ...extra });
  const topics = new Set((p.research_interests || []).map(norm));
  group('interests', (R.profile.research_interests || []).filter((t) => !topics.has(norm(t))).map((t) => item({ title: t })));
  group('education', R.education.map(({ _guess, ...v }) => item(v, (p.education || []).some((e) => sameText(e.institution, v.institution) && (e.degree === v.degree || sameText(e.field_of_study, v.field_of_study))))));
  group('experience', R.experience.map(({ _guess, ...v }) => item(v, (p.experience || []).some((e) => sameText(e.position, v.position) && sameText(e.institution, v.institution) && (!e.start || !v.start || e.start.slice(0, 4) === v.start.slice(0, 4))), { guess: _guess || [] })));
  group('publications', R.publications.map((v) => item({ ...v, doi: v.doi || '' }, E.pubs.some((x) => sameText(x.title, v.title) || (v.doi && String(x.doi || '').toLowerCase() === v.doi.toLowerCase())))));
  const subjects = p.teaching?.subjects || [];
  group('subjects', R.teaching.subjects.map((v) => item({ times: null, institution: '', ...v }, subjects.some((s) => sameText(s.title, v.title) || (v.code && sameText(s.code, v.code))))));
  const sup = p.teaching?.supervision || [];
  group('supervision', R.teaching.supervision.map((v) => {
    const cur = sup.find((s) => s.level === v.level);
    if (!cur) return item(v);
    const same = Number(cur.completed || 0) === v.completed && Number(cur.ongoing || 0) === v.ongoing;
    return item(v, same, { off: true, note: same ? '' : `Replaces your numbers now: ${cur.completed || 0} completed, ${cur.ongoing || 0} ongoing.` });
  }));
  const skillGroups = splitSkills(p.skills);
  const known = new Set(skillGroups.flatMap(([, items]) => items.map(norm)));
  group('skills', R.skills.map((g) => {
    const items = g.items.filter((x) => !known.has(norm(x)));
    const ex = skillGroups.find(([name]) => sameText(name, g.group));
    if (!items.length) return item({ group: g.group, items: g.items }, true);
    return item({ group: g.group, items }, false, ex ? { note: `Adds to your “${ex[0]}” group.` } : {});
  }));
  const langs = (p.languages || []).map(parseLanguage);
  group('languages', R.languages.map((v) => {
    const cur = langs.find((l) => sameText(l.name, v.name));
    if (!cur) return item(v);
    if (!v.level || cur.level === v.level) return item(v, true);
    return item(v, false, { off: true, note: `On your profile now as ${cur.level || 'no level'}.` });
  }));
  group('achievements', R.achievements.map((v) => item({ link: '', ...v }, (p.achievements || []).some((a) => sameText(a.title, v.title) && (!a.year || !v.year || String(a.year) === String(v.year))))));
  group('trainings', R.trainings.map((v) => item({ link: '', ...v }, (p.trainings || []).some((t) => sameText(t.title, v.title)))));
  group('certifications', R.certifications.map((t) => item({ title: t }, (p.certifications || []).some((c) => sameText(c, t)))));
  const secs = p.custom_sections || [];
  group('custom', R.custom_sections.flatMap((s) => s.items.map((x) => item({ section: s.title, ...x }, secs.some((cs) => sameText(cs.title, s.title) && (cs.items || []).some((y) => sameText(y.title, x.title)))))));
  return { rows, groups };
}
const cvBegin = (R, name, file) => ({ key: E.key, name, file, R, ...cvReview(R), attach: !!file && !E.p.cv_url, added: null });

function cvFound(R) {
  const n = (list) => list.length;
  return andList([
    n(R.education) && nOf(n(R.education), 'degree'), n(R.experience) && nOf(n(R.experience), 'job'), n(R.publications) && nOf(n(R.publications), 'publication'),
    n(R.teaching.subjects) && nOf(n(R.teaching.subjects), 'subject'), R.skills.length && nOf(R.skills.reduce((s, g) => s + g.items.length, 0), 'skill'),
    n(R.languages) && nOf(n(R.languages), 'language'), n(R.achievements) && nOf(n(R.achievements), 'award'), n(R.trainings) + n(R.certifications) && nOf(n(R.trainings) + n(R.certifications), 'course or membership', 'courses and memberships'),
    R.custom_sections.length && nOf(R.custom_sections.reduce((s, c) => s + c.items.length, 0), 'other entry', 'other entries'),
  ].filter(Boolean));
}

function secCv() {
  if (pendingCv && pendingCv.user === E.user.id) {
    CV = cvBegin(pendingCv.R, pendingCv.name, pendingCv.file);
    pendingCv = null;
  }
  if (CV && CV.key !== E.key) CV = null;
  return CV ? cvReviewSection() : cvUploadSection();
}

function cvUploadSection() {
  const what = [['user', 'Name, position and contact details'], ['link', 'LinkedIn, Scholar, ORCID and other links'], ['cap', 'Degrees, results and theses'], ['brief', 'Jobs, with dates and type of work'], ['file', 'Publications, with authors and DOI'], ['teach', 'Subjects taught and supervision'], ['tool', 'Skills and languages'], ['award', 'Awards, courses and memberships'], ['grid', 'Talks, projects and other sections']];
  return {
    body: `<div class="notice blue">${icon('shield')}<div>Your CV is read <b>here in your browser</b>. It is not sent anywhere while it is read, and nothing is saved until you choose what to add.</div></div>
      <div class="cv-drop" id="cvDrop"><div class="ic red">${icon('upload')}</div><b>Drop your CV here</b><span>PDF or Word (.docx), up to 10 MB</span>
        <label class="btn btn-red btn-sm">${icon('file')}Choose a file<input type="file" id="cvFile" accept="${CV_ACCEPT}" class="sr"></label>
        <div class="cv-prog" id="cvProg" role="status" aria-live="polite"></div></div>
      <details class="bibtex cv-paste"><summary>${icon('quote')}Or paste the text of your CV</summary>
        <textarea id="cvText" rows="8" placeholder="Open your CV, select everything, copy it and paste it here." aria-label="Text of your CV"></textarea>
        <div class="chips" style="margin-top:8px"><button type="button" class="btn btn-red btn-sm" id="cvTextGo">${icon('check')}Read this text</button></div></details>
      <h3 class="sub" style="margin-top:24px">What it fills in</h3>
      <div class="cv-what">${what.map(([ic, t]) => `<span>${icon(ic)}${esc(t)}</span>`).join('')}</div>
      <p class="help" style="margin-top:14px">Works best with a CV made in Word or Google Docs and saved as PDF. A scanned CV is a picture of text and cannot be read: paste its text instead.</p>`,
    footNote: 'Nothing is saved until you press “Add to my profile”.',
    mount: (root) => {
      const drop = root.querySelector('#cvDrop');
      const prog = root.querySelector('#cvProg');
      const start = (R, name, file) => {
        if (!cvFound(R) && !Object.keys(R.profile).length) {
          drop.classList.remove('busy');
          prog.textContent = '';
          return toast('No CV sections were found. Check that this is your CV, or paste its text instead.', { tone: 'err' });
        }
        CV = cvBegin(R, name, file);
        drawSection();
        document.getElementById('edMain')?.scrollIntoView({ block: 'start' });
      };
      const read = async (file) => {
        if (!file || drop.classList.contains('busy')) return;
        drop.classList.add('busy');
        prog.textContent = 'Reading your CV…';
        try {
          const lib = await import('./cvread.js');
          const lines = await lib.readCvFile(file, (n, total) => { prog.textContent = `Reading page ${n} of ${total}…`; });
          start(lib.parseCv(lines), file.name, isPdf(file) ? file : null);
        } catch (e) {
          drop.classList.remove('busy');
          prog.textContent = '';
          toast(e.message || 'That file could not be read.', { tone: 'err' });
        }
      };
      root.querySelector('#cvFile').onchange = (e) => read(e.target.files[0]);
      drop.ondragover = (e) => {
        e.preventDefault();
        drop.classList.add('over');
      };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => {
        e.preventDefault();
        drop.classList.remove('over');
        read(e.dataTransfer?.files?.[0]);
      };
      root.querySelector('#cvTextGo').onclick = async () => {
        const text = root.querySelector('#cvText').value;
        if (text.trim().length < 40) return toast('Paste the whole text of your CV first.', { tone: 'err' });
        const lib = await import('./cvread.js');
        start(lib.parseCv(lib.linesFromText(text)), 'Pasted text', null);
      };
    },
  };
}

function cvHeadHtml(title, ic, list) {
  const on = list.filter((x) => x.on).length;
  const all = on && list.filter((x) => !x.dup).every((x) => x.on);
  return `<header><h4>${icon(ic)}${esc(title)}</h4><span class="n" data-n>${on} of ${list.length} ticked</span><button type="button" class="btn btn-text btn-sm" data-cv="all">${all ? 'Untick all' : 'Tick all'}</button></header>`;
}
function cvRowHtml(r, i) {
  const f = CV_PROFILE.find((x) => x.name === r.name);
  const now = f.name === 'profile_type' ? TYPES[r.now]?.label || r.now : r.now;
  return `<div class="cvr-row${r.on ? '' : ' off'}" data-row="${i}"><input type="checkbox" class="cvr-tick" data-pick${r.on ? ' checked' : ''} aria-label="Add ${esc(f.label)}">
    <div class="cvr-fld">${fieldHtml({ ...f, required: false, optional: false }, r.value)}${now ? `<div class="cvr-was">On your profile now: <span>${esc(short(now, 160))}</span></div>` : ''}</div></div>`;
}
function cvSumHtml(kind, it) {
  const errs = it.on ? Object.keys({ ...cvErrors(kind, it.v), ...(it.errs || {}) }).filter((k) => k !== '_') : [];
  const labels = [...new Set(errs.map((n) => (CV_KINDS[kind].fields.find((f) => f.name === n)?.label || n).toLowerCase()))];
  return `${CV_KINDS[kind].sum(it.v)}${it.dup ? `<div class="cvr-note">${icon('check')}Already on your profile.</div>` : ''}${it.note ? `<div class="cvr-note">${icon('info')}${esc(it.note)}</div>` : ''}
    ${(it.guess || []).filter((g) => CV_GUESS[g]).map((g) => `<div class="cvr-note guess">${icon('alert')}${esc(CV_GUESS[g])}</div>`).join('')}
    ${it.errs?._ ? `<div class="warn">${icon('alert')}${esc(it.errs._)}</div>` : ''}${labels.length ? `<div class="warn">${icon('alert')}Needs ${esc(andList(labels))}. Press Edit to add it, or untick this entry.</div>` : ''}`;
}
function cvItemHtml(g, gi, it, ii) {
  const K = CV_KINDS[g.kind];
  return `<div class="cvr-item${it.on ? '' : ' off'}${it.open ? ' open' : ''}" data-g="${gi}" data-i="${ii}">
    <input type="checkbox" class="cvr-tick" data-pick${it.on ? ' checked' : ''} aria-label="Add ${esc(short(K.name(it.v) || K.title, 70))}">
    <div class="cvr-sum">${cvSumHtml(g.kind, it)}</div>
    <button type="button" class="btn btn-text btn-sm cvr-ed" data-cv-edit aria-expanded="${!!it.open}">${icon(it.open ? 'check' : 'edit')}${it.open ? 'Done' : 'Edit'}</button>
    ${it.open ? `<div class="cvr-form form">${K.fields.map((f) => fieldHtml(f, it.v[f.name])).join('')}</div>` : ''}</div>`;
}
function cvGroupHtml(g, gi) {
  const K = CV_KINDS[g.kind];
  if (g.kind === 'interests') {
    return `<section class="cvr-grp" data-gi="${gi}">${cvHeadHtml(K.title, K.icon, g.items)}<div class="cvr-chips">${g.items.map((it, ii) => `<label class="cvr-chip${it.on ? ' on' : ''}" data-g="${gi}" data-i="${ii}"><input type="checkbox" data-pick${it.on ? ' checked' : ''}>${esc(it.v.title)}</label>`).join('')}</div></section>`;
  }
  const shown = g.all ? g.items : g.items.slice(0, 12);
  const more = g.items.length - shown.length;
  const typeGuess = g.items.some((it) => it.guess?.includes('type'));
  return `<section class="cvr-grp" data-gi="${gi}">${cvHeadHtml(K.title, K.icon, g.items)}${typeGuess ? `<p class="cvr-gnote">${icon('info')}Jobs are marked full-time unless your CV says otherwise. Press Edit to change any that were part-time.</p>` : ''}<div class="cvr-list">${shown.map((it, ii) => cvItemHtml(g, gi, it, ii)).join('')}
    ${more ? `<button type="button" class="btn btn-line btn-sm" data-cv="more">Show ${more} more</button>` : ''}</div></section>`;
}

function cvReviewSection() {
  const C = CV;
  const left = C.rows.length + C.groups.reduce((n, g) => n + g.items.length, 0);
  const pubsNote = C.added?.pubs && !E.user.is_superuser ? ' Publications appear on your profile once a QRARG admin has checked them.' : '';
  const added = C.added ? `<div class="notice green">${icon('check')}<div><b>Added to your profile:</b> ${esc(C.added.text)}.${pubsNote}${C.added.failed ? ` <b>${nOf(C.added.failed, 'entry', 'entries')} could not be added</b>: see below.` : ''}
    <div class="chips" style="margin-top:10px"><a class="btn btn-line btn-sm" href="#/p/${encodeURIComponent(E.p.slug)}">${icon('eye')}View my profile</a><a class="btn btn-text btn-sm" href="${secHref('personal')}">Check my details${icon('next')}</a></div></div></div>` : '';
  const reset = `<button type="button" class="btn btn-text btn-sm" data-cv="reset">${icon('refresh')}Read another CV</button>`;
  if (!left) {
    return {
      body: `${added}<div class="le-empty"><b>${C.added ? 'Everything you ticked is on your profile now.' : 'Everything in this CV is already on your profile.'}</b> You can read another CV, or edit any section from the menu.<div class="chips" style="justify-content:center;margin-top:12px">${reset}</div></div>`,
      footNote: 'Use the menu to check or edit any section.',
      mount: (root) => { root.querySelector('[data-cv="reset"]').onclick = () => { CV = null; drawSection(); }; },
    };
  }
  const found = cvFound(C.R);
  return {
    body: `${added}<div class="cvr" id="cvRev">
      <div class="cvr-head"><div class="ic red">${icon('file')}</div><div class="grow"><b>${esc(C.name)}</b><small>${found ? `Found ${esc(found)}.` : 'Found your contact details.'}</small></div>${reset}</div>
      ${C.added ? '' : `<p class="help cvr-intro">Tick what to add to your profile, and press <b>Edit</b> to correct an entry first. Entries already on your profile, and details that would replace what you have, start unticked.</p>`}
      ${C.rows.length ? `<section class="cvr-grp" data-gi="rows">${cvHeadHtml('Name, position and contact', 'user', C.rows)}<div class="cvr-rows">${C.rows.map(cvRowHtml).join('')}</div></section>` : ''}
      ${C.groups.map(cvGroupHtml).join('')}
      <div class="cvr-bar"><span class="cvr-count" id="cvCount"></span>${C.file ? `<label class="check"><input type="checkbox" id="cvAttach"${C.attach ? ' checked' : ''}>Also offer this PDF as your downloadable CV${E.p.cv_url ? ' (replaces the current one)' : ''}</label>` : ''}<span class="grow"></span>
        <button type="button" class="btn btn-red" id="cvGo">${icon('check')}Add to my profile</button></div></div>`,
    footNote: 'Nothing is saved until you press “Add to my profile”.',
    mount: cvWire,
  };
}

function cvCount(box) {
  const C = CV;
  const n = C.rows.filter((r) => r.on).length + C.groups.reduce((s, g) => s + g.items.filter((x) => x.on).length, 0);
  box.querySelector('#cvCount').textContent = n ? `${nOf(n, 'item')} ticked` : 'Nothing ticked yet';
  box.querySelector('#cvGo').disabled = !n && !(C.file && C.attach);
  box.querySelectorAll('.cvr-grp').forEach((sec) => {
    const list = sec.dataset.gi === 'rows' ? C.rows : C.groups[Number(sec.dataset.gi)].items;
    const on = list.filter((x) => x.on).length;
    sec.querySelector('[data-n]').textContent = `${on} of ${list.length} ticked`;
    sec.querySelector('[data-cv="all"]').textContent = on && list.filter((x) => !x.dup).every((x) => x.on) ? 'Untick all' : 'Tick all';
  });
}
function cvWire(root) {
  const box = root.querySelector('#cvRev');
  root.querySelectorAll('[data-cv="reset"]').forEach((b) => { b.onclick = () => { CV = null; drawSection(); }; });
  if (!box) return;
  const C = CV;
  const at = (el) => {
    const row = el.closest('[data-row]');
    if (row) return { row: C.rows[Number(row.dataset.row)], el: row };
    const node = el.closest('[data-g][data-i]');
    if (!node) return {};
    const g = C.groups[Number(node.dataset.g)];
    return { g, it: g.items[Number(node.dataset.i)], el: node };
  };
  const wireItem = (m) => {
    const form = m.el.querySelector('.cvr-form');
    if (!form) return;
    wireTags(form, () => readItem(m));
    wireOffWhen(form);
  };
  const readItem = (m) => {
    if (m.row) {
      const f = CV_PROFILE.find((x) => x.name === m.row.name);
      m.row.value = readForm(m.el, [f])[f.name];
      return;
    }
    const form = m.el?.querySelector('.cvr-form');
    if (!m.it || !form) return;
    const before = m.it.v;
    m.it.v = { ...before, ...readForm(form, CV_KINDS[m.g.kind].fields) };
    if (m.it.v.start !== before.start || m.it.v.end !== before.end) m.it.guess = (m.it.guess || []).filter((x) => x !== 'months');
    if (m.it.v.employment_type !== before.employment_type) m.it.guess = (m.it.guess || []).filter((x) => x !== 'type');
    m.it.errs = null;
    m.el.querySelector('.cvr-sum').innerHTML = cvSumHtml(m.g.kind, m.it);
  };
  const redraw = (m, focus) => {
    const wrap = document.createElement('div');
    wrap.innerHTML = cvItemHtml(m.g, Number(m.el.dataset.g), m.it, Number(m.el.dataset.i));
    const el = wrap.firstElementChild;
    m.el.replaceWith(el);
    m.el = el;
    wireItem(m);
    if (focus) (m.it.open ? el.querySelector('.cvr-form input:not([type=checkbox]), .cvr-form select') : el.querySelector('[data-cv-edit]'))?.focus();
  };
  box.querySelectorAll('.cvr-item.open').forEach((el) => wireItem(at(el)));
  box.onchange = (e) => {
    const t = e.target;
    if (!t.isConnected) return;
    if (t.id === 'cvAttach') {
      C.attach = t.checked;
      return cvCount(box);
    }
    const m = at(t);
    if (t.matches('[data-pick]')) {
      const x = m.row || m.it;
      x.on = t.checked;
      m.el.classList.toggle('off', !x.on);
      m.el.classList.toggle('on', x.on);
      if (m.it && m.g.kind !== 'interests') m.el.querySelector('.cvr-sum').innerHTML = cvSumHtml(m.g.kind, m.it);
      return cvCount(box);
    }
    readItem(m);
  };
  box.oninput = (e) => {
    if (!e.target.isConnected || e.target.matches('[data-pick]')) return;
    updateCounter(box, e.target);
    readItem(at(e.target));
  };
  box.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || !box.contains(b)) return;
    if (b.hasAttribute('data-cv-edit')) {
      const m = at(b);
      settleFocus();
      m.it.open = !m.it.open;
      return redraw(m, true);
    }
    const sec = b.closest('[data-gi]');
    if (b.dataset.cv === 'all') {
      const list = sec.dataset.gi === 'rows' ? C.rows : C.groups[Number(sec.dataset.gi)].items;
      const tick = !(list.some((x) => x.on) && list.filter((x) => !x.dup).every((x) => x.on));
      list.forEach((x) => { x.on = tick ? x.on || !x.dup : false; });
      drawSection();
      document.querySelector(`#cvRev [data-gi="${sec.dataset.gi}"] [data-cv="all"]`)?.focus();
    } else if (b.dataset.cv === 'more') {
      C.groups[Number(sec.dataset.gi)].all = true;
      drawSection();
    }
  };
  box.querySelector('#cvGo').onclick = () => cvImport();
  cvCount(box);
}
function cvShowErrors() {
  const box = document.getElementById('cvRev');
  if (!box) return;
  CV.rows.forEach((r, i) => { if (r.errs) showErrors(box.querySelector(`[data-row="${i}"]`), r.errs); });
  CV.groups.forEach((g, gi) => g.items.forEach((it, ii) => {
    const form = it.errs && box.querySelector(`[data-g="${gi}"][data-i="${ii}"] .cvr-form`);
    if (form) showErrors(form, it.errs);
  }));
  const first = box.querySelector('.fld.bad input, .fld.bad select, .fld.bad textarea, .cvr-item .warn');
  first?.scrollIntoView({ block: 'center' });
  if (first?.matches('input, select, textarea')) first.focus({ preventScroll: true });
}

/** Keeps each "Group: a, b" string within the 400 characters the server allows. */
function skillStrings(groups) {
  const out = [];
  for (const [g, items] of groups) {
    if (g === 'Other skills') {
      out.push(...items.map((x) => x.slice(0, 400)));
      continue;
    }
    let cur = [];
    const flush = () => {
      if (cur.length) out.push(`${g}: ${cur.join(', ')}`);
      cur = [];
    };
    for (const x of items) {
      if (`${g}: ${[...cur, x].join(', ')}`.length > 400) flush();
      cur.push(x);
    }
    flush();
  }
  return out.slice(0, 40);
}

async function cvImport() {
  const C = CV;
  settleFocus();
  const ticked = (kind) => C.groups.filter((g) => g.kind === kind).flatMap((g) => g.items.filter((x) => x.on));
  // 1. Every ticked entry must be complete first.
  let bad = 0;
  for (const r of C.rows) {
    r.errs = null;
    if (!r.on) continue;
    const f = CV_PROFILE.find((x) => x.name === r.name);
    const errs = validate([f], { [f.name]: r.value });
    if (Object.keys(errs).length) {
      r.errs = errs;
      bad++;
    }
  }
  for (const g of C.groups) {
    for (const it of g.items) {
      it.errs = null;
      if (!it.on || g.kind === 'interests') continue;
      const errs = cvErrors(g.kind, it.v);
      if (Object.keys(errs).length) {
        it.errs = errs;
        it.open = true;
        g.all = true;
        bad++;
      }
    }
  }
  if (bad) {
    drawSection();
    cvShowErrors();
    return toast(`${nOf(bad, 'ticked entry needs', 'ticked entries need')} a fix. Complete ${bad > 1 ? 'them' : 'it'}, or untick ${bad > 1 ? 'them' : 'it'}.`, { tone: 'err' });
  }
  // 2. Profile fields and lists stored on the profile: one save.
  const p = E.p;
  const patch = {};
  for (const r of C.rows) if (r.on) patch[r.name] = r.value;
  const topics = ticked('interests').map((x) => x.v.title);
  if (topics.length) patch.research_interests = [...new Set([...(p.research_interests || []), ...topics])].slice(0, 20);
  if (ticked('skills').length) {
    const groups = splitSkills(p.skills).map(([g, items]) => [g, [...items]]);
    for (const { v } of ticked('skills')) {
      const ex = groups.find(([g]) => sameText(g, v.group));
      if (ex) ex[1].push(...v.items.filter((x) => !ex[1].some((y) => sameText(y, x))));
      else groups.push([v.group, [...v.items]]);
    }
    patch.skills = skillStrings(groups);
  }
  if (ticked('languages').length) {
    const list = (p.languages || []).map(parseLanguage);
    for (const { v } of ticked('languages')) {
      const ex = list.find((l) => sameText(l.name, v.name));
      if (ex) ex.level = v.level || ex.level;
      else list.push({ name: v.name, level: v.level });
    }
    patch.languages = list.slice(0, 15).map(formatLanguage);
  }
  const certs = ticked('certifications').map((x) => x.v.title).filter((c) => !(p.certifications || []).some((y) => sameText(y, c)));
  if (ticked('certifications').length) patch.certifications = [...(p.certifications || []), ...certs].slice(0, 40);
  if (ticked('achievements').length) patch.achievements = [...(p.achievements || []), ...ticked('achievements').map((x) => x.v)].slice(0, 50);
  if (ticked('trainings').length) patch.trainings = [...(p.trainings || []), ...ticked('trainings').map((x) => x.v)].slice(0, 60);
  const skipped = new Set();
  if (ticked('custom').length) {
    const secs = (p.custom_sections || []).map((s) => ({ ...s, items: [...(s.items || [])] }));
    for (const it of ticked('custom')) {
      const { section, ...x } = it.v;
      let s = secs.find((y) => sameText(y.title, section));
      if (!s && secs.length < 10) secs.push((s = { title: section, items: [] }));
      if (!s || s.items.length >= 50) skipped.add(it);
      else s.items.push(x);
    }
    patch.custom_sections = secs;
  }
  if (ticked('subjects').length || ticked('supervision').length) {
    const t = p.teaching || {};
    const supervision = [...(t.supervision || [])];
    for (const { v } of ticked('supervision')) {
      const i = supervision.findIndex((s) => s.level === v.level);
      if (i >= 0) supervision[i] = { ...supervision[i], completed: v.completed, ongoing: v.ongoing };
      else supervision.push(v);
    }
    patch.teaching = { ...t, subjects: [...(t.subjects || []), ...ticked('subjects').map((x) => x.v)].slice(0, 60), supervision: supervision.slice(0, 12) };
  }
  const keys = Object.keys(patch);
  const undoPatch = Object.fromEntries(keys.filter((k) => k !== 'profile_type' || p[k]).map((k) => [k, p[k] ?? (Array.isArray(patch[k]) ? [] : typeof patch[k] === 'object' ? {} : '')]));
  const snapshot = structuredClone({ rows: C.rows, groups: C.groups });
  const cvBefore = p.cv_url || '';
  const btn = document.getElementById('cvGo');
  if (btn) btn.disabled = true;
  await saving(async () => {
    try {
      if (keys.length) await patchProfile(patch);
    } catch (e) {
      if (btn) btn.disabled = false;
      if (e.status !== 400) return toast(e.message, { tone: 'err' });
      const errs = mapErrors(e.fields);
      C.rows.forEach((r) => { if (r.on && errs[r.name]) r.errs = { [r.name]: errs[r.name] }; });
      drawSection();
      cvShowErrors();
      return toast(`Nothing was saved: ${Object.values(errs).join(' ')}`, { tone: 'err' });
    }
    C.rows.forEach((r) => { if (r.on) r.done = true; });
    for (const g of C.groups) {
      if (['education', 'experience', 'publications'].includes(g.kind)) continue;
      g.items.forEach((it) => { if (it.on && !skipped.has(it)) it.done = true; });
    }
    skipped.forEach((it) => { it.errs = { _: 'Not added: you already have 10 sections of your own, or 50 entries in this one.' }; });
    // 3. Degrees, jobs and publications are separate records.
    const created = [];
    let failed = skipped.size;
    const post = async (url, body, it) => {
      try {
        const r = await api(`${url}${qs()}`, { method: 'POST', body });
        created.push([url, r.id]);
        it.done = true;
      } catch (e) {
        it.errs = e.status === 400 ? mapErrors(e.fields) : { _: e.message };
        it.open = e.status === 400;
        failed++;
      }
    };
    for (const it of ticked('education')) await post('my-education/', pick(it.v, EDU_KEYS), it);
    for (const it of ticked('experience')) await post('my-experience/', pick(it.v, EXP_KEYS), it);
    for (const it of ticked('publications')) await post('my-publications/', pick(pubFromForm(it.v), PUB_KEYS), it);
    let attached = false;
    if (C.attach && C.file) {
      try {
        const form = new FormData();
        form.append('cv', C.file, 'cv.pdf');
        await api(`me/${qs()}`, { method: 'PATCH', form });
        attached = true;
        C.attach = false;
      } catch (e) {
        toast(`Your CV file was not attached: ${e.fields ? Object.values(mapErrors(e.fields)).join(' ') : e.message}`, { tone: 'err' });
      }
    }
    try {
      E.p = await api(`me/${qs()}`);
      E.pubs = await api(`my-publications/${qs()}`);
    } catch { /* the next visit reloads them */ }
    const count = (kind) => C.groups.filter((g) => g.kind === kind).reduce((n, g) => n + g.items.filter((x) => x.done).length, 0);
    const tally = [
      [C.rows.filter((r) => r.done).length, 'detail', 'details'], [count('education'), 'degree', 'degrees'], [count('experience'), 'job', 'jobs'],
      [count('publications'), 'publication', 'publications'], [count('subjects'), 'subject', 'subjects'], [count('supervision'), 'supervision level', 'supervision levels'],
      [count('interests'), 'research topic', 'research topics'], [count('skills'), 'skill group', 'skill groups'], [count('languages'), 'language', 'languages'],
      [count('achievements'), 'award', 'awards'], [count('trainings'), 'course', 'courses'], [count('certifications'), 'membership', 'memberships'], [count('custom'), 'other entry', 'other entries'],
    ].filter(([n]) => n);
    const total = tally.reduce((sum, [n]) => sum + n, 0);
    const parts = tally.map(([n, one, many]) => nOf(n, one, many));
    if (attached) parts.push('your CV file');
    const text = andList(parts) || 'nothing';
    C.added = { text, failed, pubs: count('publications') };
    C.rows = C.rows.filter((r) => !r.done);
    C.groups.forEach((g) => { g.items = g.items.filter((it) => !it.done); });
    C.groups = C.groups.filter((g) => g.items.length);
    afterChange();
    drawSection();
    if (failed) cvShowErrors();
    else window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!parts.length) return;
    toast(total ? `Added ${nOf(total, 'item')} from your CV.` : 'Attached your CV file.', {
      undo: async () => {
        try {
          for (const [url, id] of created.reverse()) await api(`${url}${encodeURIComponent(id)}/${qs()}`, { method: 'DELETE' }).catch(() => {});
          if (Object.keys(undoPatch).length) await patchProfile(undoPatch);
          if (attached) await patchProfile({ cv_url: cvBefore });
          E.p = await api(`me/${qs()}`);
          E.pubs = await api(`my-publications/${qs()}`);
          CV = { ...C, ...snapshot, attach: attached || C.attach, added: null };
          afterChange();
          drawSection();
          toast('Import undone. Your CV is still here to review.');
        } catch (e) {
          toast(e.message, { tone: 'err' });
        }
      },
    });
  });
}

/* ------------------------------------------------------------------ onboarding: no profile yet */
const ONB_EXAMPLE = {
  academic: { designation: 'Assistant Professor', institution: 'University of Dhaka', department: 'Department of EEE' },
  researcher: { designation: 'Research Assistant', institution: 'QRARG', department: 'Robotics Lab' },
  industry: { designation: 'Senior Automation Engineer', institution: 'Example Automation Ltd.', department: 'Research & Development' },
  member: { designation: 'BSc student, CSE', institution: 'Daffodil International University', department: 'Department of CSE' },
};
function renderOnboarding(app, user, step = 1, picked = null, values = {}) {
  E = null;
  document.title = 'Create your profile · QRARG Experts';
  const ex = ONB_EXAMPLE[picked || 'academic'];
  const fields = [
    F('title', 'Title', 'text', { max: 20, optional: true, placeholder: 'Dr', suggestions: SUGGEST.titles }),
    F('first_name', 'First name', 'text', { required: true, max: 60, placeholder: 'Ayesha', autocomplete: 'given-name' }),
    F('last_name', 'Last name', 'text', { max: 60, placeholder: 'Rahman', autocomplete: 'family-name' }),
    F('designation', picked === 'member' ? 'Current position, or what you study' : 'Current position', 'text', { required: true, max: 120, placeholder: ex.designation }),
    F('institution', picked === 'industry' ? 'Company' : 'Institution', 'text', { required: true, max: 200, placeholder: ex.institution }),
    F('department', 'Department or team', 'text', { max: 160, optional: true, placeholder: ex.department }),
    F('location', 'City and country', 'text', { max: 120, placeholder: 'Dhaka, Bangladesh' }),
  ];
  const v = { first_name: user.first_name, last_name: user.last_name, ...values };
  const fromCv = pendingCv?.user === user.id;
  app.innerHTML = `<div class="wrap"><div class="onb"><div class="ed-card">
    <header><div class="hic">${icon('sparkle')}</div><div><h2>Create your QRARG profile</h2><p>Step ${step} of 2: ${step === 1 ? 'start from your CV, or choose the category that fits you best.' : 'add the basics. You can fill in everything else straight after.'}</p></div></header>
    <div class="steps" aria-hidden="true"><span class="on"></span><span class="${step === 2 ? 'on' : ''}"></span></div>
    <div class="ed-body">${step === 1 ? `<div class="cv-start"><div class="ic red">${icon('file')}</div><div class="grow"><b>Have a CV? Start from it</b><span id="onbCvMsg">${fromCv ? `Using ${esc(pendingCv.name)}. Choose a category below, or upload another file.` : 'Upload it and the basics are filled in for you. Then you choose what else to add from it: degrees, jobs, publications and more.'}</span></div><label class="btn btn-line btn-sm">${icon('upload')}Upload CV<input type="file" id="onbCv" accept="${CV_ACCEPT}" class="sr"></label></div>
      <p class="or"><span>or choose your category</span></p><div class="types">${TYPE_IDS.map((id) => typeCard(id, id === picked)).join('')}</div>`
    : `${fromCv ? `<div class="notice green" data-type="${picked}">${icon('file')}<div>Filled in from <b>${esc(pendingCv.name)}</b>, which reads like ${/^[aeiou]/i.test(TYPES[picked].label) ? 'an' : 'a'} <b>${esc(TYPES[picked].label.toLowerCase())}</b> profile (press Back to choose another category). Check these details and create your profile. Next, you choose what else to add from your CV.</div></div>` : `<div class="notice blue t-${picked}">${icon(TYPES[picked].icon)}<div>Suggested category: <b>${esc(TYPES[picked].label)}</b>. ${esc(TYPES[picked].blurb)}</div></div>`}${formHtml(fields, v)}`}</div>
    <div class="ed-foot">${step === 1
      ? `<span class="state">${icon('info')}A QRARG admin confirms the category later.</span><span class="grow"></span><button type="button" class="btn btn-red" id="onbNext"${picked ? '' : ' disabled'}>Next${icon('next')}</button>`
      : `<button type="button" class="btn btn-text" id="onbBack">${icon('back')}Back</button><span class="grow"></span><button type="button" class="btn btn-red" id="onbCreate">${icon('check')}Create my profile</button>`}</div>
  </div><p class="help" style="text-align:center;margin-top:12px">${user.is_superuser ? 'Nothing is public until you preview your profile and press Publish.' : 'Your profile is private. It goes on the Experts page only after QRARG approves your membership.'}</p></div></div>`;
  if (step === 1) {
    app.querySelectorAll('[data-ptype]').forEach((b) => {
      b.onclick = () => renderOnboarding(app, user, 1, b.dataset.ptype, values);
      b.ondblclick = () => renderOnboarding(app, user, 2, b.dataset.ptype, values);
    });
    document.getElementById('onbNext').onclick = () => renderOnboarding(app, user, 2, picked, values);
    document.getElementById('onbCv').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const msg = document.getElementById('onbCvMsg');
      msg.textContent = 'Reading your CV…';
      try {
        const lib = await import('./cvread.js');
        const R = lib.parseCv(await lib.readCvFile(file, (n, total) => { msg.textContent = `Reading page ${n} of ${total}…`; }));
        pendingCv = { user: user.id, name: file.name, file: isPdf(file) ? file : null, R };
        const pre = Object.fromEntries(['title', 'first_name', 'last_name', 'designation', 'institution', 'department', 'location'].filter((k) => R.profile[k]).map((k) => [k, R.profile[k]]));
        renderOnboarding(app, user, 2, R.type, { ...values, ...pre });
      } catch (err) {
        msg.textContent = err.message || 'That file could not be read.';
        toast(msg.textContent, { tone: 'err' });
      }
    };
    return;
  }
  const form = document.getElementById('secForm');
  form.querySelector('input:not([value]), input[value=""]')?.focus();
  document.getElementById('onbBack').onclick = () => renderOnboarding(app, user, 1, picked, readForm(form, fields));
  const create = async () => {
    const vals = readForm(form, fields);
    const errs = validate(fields, vals);
    if (Object.keys(errs).length) return showErrors(form, errs);
    const btn = document.getElementById('onbCreate');
    btn.disabled = true;
    try {
      const r = await api('me/', { method: 'POST', body: { profile_type: picked, ...vals } });
      session.profile = r.profile;
      clearCache();
      document.dispatchEvent(new CustomEvent('people:profile-changed'));
      toast(fromCv ? 'Profile created. Now choose what else to add from your CV.' : 'Profile created. Add a photo next.');
      location.hash = fromCv ? '#/edit?s=cv' : '#/edit?s=photo';
    } catch (e) {
      btn.disabled = false;
      if (e.status === 400) showErrors(form, mapErrors(e.fields));
      else toast(e.message, { tone: 'err' });
    }
  };
  document.getElementById('onbCreate').onclick = create;
  form.onsubmit = (e) => {
    e.preventDefault();
    create();
  };
}

/* Ctrl/Cmd+S saves the open section form. */
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && document.querySelector('[data-save]')) {
    e.preventDefault();
    document.querySelector('[data-save]').click();
  }
});
