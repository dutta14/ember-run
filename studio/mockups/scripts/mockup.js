// S0 mockups: pre-drawn states joined by links (decision 14). This file only
// shows the state named in ?s=, follows navigation, manages dialog focus,
// cycles zones with F6 and opens the shortcut sheet. Nothing here simulates
// Studio behaviour; S1 builds that for real.

const params = new URLSearchParams(location.search);
const state = params.get('s') || 'default';
const root = document.documentElement;
const visible = (el) => !!el && el.getClientRects().length > 0;
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

// Narrow-only states that reuse another state's blocks; CSS reads root[data-s].
const ALIASES = { 'tuning-open': 'default', 'drawers-closed': 'default' };

function show() {
  const blocks = $$('.st-v[data-s]');
  const has = (b, name) => b.dataset.s.split(' ').includes(name);
  const drawn = ALIASES[state] || state;
  const known = blocks.some((b) => has(b, drawn));
  const s = known ? drawn : 'default';
  root.dataset.s = known ? state : 'default';
  for (const b of blocks) b.hidden = !has(b, s);
  for (const btn of $$('[data-narrow-strip]')) {
    const right = btn.dataset.narrowStrip === 'right';
    const open = root.dataset.s !== 'drawers-closed' && (root.dataset.s === 'tuning-open') === right;
    btn.setAttribute('aria-expanded', String(open));
    btn.dataset.go = open ? 'drawers-closed' : right ? 'tuning-open' : 'default';
  }
  const vp = $$('.st-viewport').find(visible) || $$('[data-zone-land]').find(visible);
  if (vp) vp.id = 'st-viewport';
  for (const sel of $$('select[data-go-select]')) {
    const i = [...sel.options].findIndex((o) => o.value === s);
    sel.selectedIndex = i;
  }
  if (params.get('focus') === 'all') document.body.classList.add('st-force-focus');
  if (s === 'shortcuts') openKeys(null);
}

function goTo(s, fid) {
  if (s === 'back') return history.back();
  const p = new URLSearchParams({ s });
  if (fid) p.set('f', fid);
  location.search = p.toString();
}

function initialFocus() {
  const fid = params.get('f');
  const target = (fid && $$(`[data-fid="${fid}"]`).find(visible)) || $$('[data-autofocus]').find(visible);
  if (target) target.focus();
}

// Shortcut sheet: one static dialog per page.
const sheet = document.querySelector('[data-keys-sheet]');
let sheetOpener = null;
function openKeys(opener) {
  if (!sheet) return;
  sheetOpener = opener;
  sheet.hidden = false;
  sheet.querySelector('[data-autofocus]')?.focus();
}
function closeKeys() {
  if (!sheet || sheet.hidden) return false;
  sheet.hidden = true;
  if (state === 'shortcuts') return goTo('default'), true;
  (sheetOpener || document.querySelector('[data-keys-open]'))?.focus();
  return true;
}

function modal() {
  return $$('[aria-modal="true"], [role="alertdialog"]').find(visible);
}

function trapTab(e, box) {
  const f = $$('button, a[href], input, select, summary, [tabindex="0"]', box).filter((el) => visible(el) && !el.disabled);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (!box.contains(document.activeElement)) { first.focus(); e.preventDefault(); }
  else if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
  else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
}

function cycleZones(back) {
  const zones = $$('[data-zone]').filter(visible);
  if (!zones.length) return;
  const cur = zones.findIndex((z) => z.contains(document.activeElement));
  const next = zones[(cur + (back ? -1 : 1) + zones.length) % zones.length];
  let land = next.matches('[data-zone-land]') ? next : $$('[data-zone-land]', next).find(visible) || next;
  if (land.tabIndex < 0) land = $$('[tabindex="0"], button:not([disabled]), input:not([disabled]), a[href]', land).find(visible) || land;
  land.focus();
}

function moveRadio(e) {
  const group = e.target.closest('[role="radiogroup"]');
  if (!group || e.target.getAttribute('role') !== 'radio') return false;
  const radios = $$('[role="radio"]', group);
  const i = radios.indexOf(e.target);
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  const j = e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1 : d ? (i + d + radios.length) % radios.length : -1;
  if (j < 0) return false;
  radios[j].focus();
  radios[j].click();
  return true;
}

const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) && !['checkbox', 'radio', 'range', 'button'].includes(el.type);
const singleKeysOn = () => !document.querySelector('[data-single-keys]') || document.querySelector('[data-single-keys]').checked;

function keyName(e) {
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return `${mod ? 'mod+' : ''}${e.shiftKey && mod ? 'shift+' : ''}${k}`;
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-go], [data-focus], [data-dismiss], [data-keys-open], [data-keys-close], [data-mock-toggle]');
  if (!el || el.matches('form, input, select')) return;
  if (el.getAttribute('aria-disabled') === 'true') return;
  if (el.matches('[data-keys-open]')) return openKeys(el);
  if (el.matches('[data-keys-close]')) return closeKeys();
  if (el.matches('[data-mock-toggle]')) {
    const strip = el.closest('.st-mock');
    const collapsed = strip.classList.toggle('st-mock--collapsed');
    el.setAttribute('aria-expanded', String(!collapsed));
    el.textContent = collapsed ? el.dataset.tab : el.dataset.hide;
    for (const sib of $$(':scope > :not([data-mock-toggle])', strip)) sib.hidden = collapsed;
    return;
  }
  if (el.matches('[data-dismiss]')) {
    el.parentElement.hidden = true;
    return;
  }
  if (el.matches('[data-focus]')) return document.querySelector(el.dataset.focus)?.focus();
  e.preventDefault();
  goTo(el.dataset.go, el.dataset.fid);
});

document.addEventListener('change', (e) => {
  if (e.target.matches('select[data-go-select]') && e.target.value) goTo(e.target.value);
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-go-submit]');
  if (!form) return;
  e.preventDefault();
  goTo(form.dataset.go);
});

document.addEventListener('keydown', (e) => {
  const box = (sheet && !sheet.hidden && sheet) || modal();
  if (e.key === 'Tab' && box) return trapTab(e, box);
  if (e.key === 'F6') { e.preventDefault(); return cycleZones(e.shiftKey); }
  if (e.key === 'Escape') {
    if (closeKeys()) return;
    const esc = (e.target.closest && e.target.closest('[data-esc-only]')) || box?.closest('[data-esc]') || box?.querySelector('[data-esc]') || $$('[data-esc]').find(visible);
    if (esc) { e.preventDefault(); goTo(esc.dataset.esc || esc.dataset.go); }
    return;
  }
  if (moveRadio(e)) return e.preventDefault();
  if (box) return;
  const name = keyName(e);
  const isMod = name.startsWith('mod+');
  if (!isMod && (typing(e.target) || !singleKeysOn())) return;
  if (name === '?' || (e.key === '?' && !isMod)) { e.preventDefault(); return openKeys(document.activeElement); }
  const target = $$('[data-kbd]').find((el) => visible(el) && el.dataset.kbd.split(' ').includes(name));
  if (!target) return;
  e.preventDefault();
  if (target.matches('input')) return target.focus();
  const dest = target.getAttribute('aria-disabled') === 'true' ? target.dataset.kbdGo : target.dataset.go;
  if (dest) goTo(dest);
});

show();
root.classList.add('st-ready');
initialFocus();
