import { telegram } from './api.js';

const svgNamespace = 'http://www.w3.org/2000/svg';

const glyphs = {
  calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2m3 12h2m4 0h2',
  people: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-3.9M14 6.1a4 4 0 0 1 0 7.8M13.5 10a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  history: 'M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7m2-5v5l3 2',
  stats: 'M3 3v17a1 1 0 0 0 1 1h17M8 17v-4m5 4V8m5 9V5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Zm6 11v-7h6v7',
  food: 'M4 3v6a2 2 0 0 0 2 2h1m2-8v6a2 2 0 0 1-2 2m0-8v18m13 0V3c-3 1.5-5 4.5-5 9h5',
  box: 'm3 8 9-5 9 5v8l-9 5-9-5Zm0 0 9 5 9-5m-9 5v8m-4.5-15.5 9 5',
  heart: 'M20.8 8.6c0 4.2-8.8 9.4-8.8 9.4S3.2 12.8 3.2 8.6A4.4 4.4 0 0 1 12 7.8a4.4 4.4 0 0 1 8.8.8Z',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  search: 'm21 21-4.2-4.2M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  check: 'm5 12 4 4L19 6',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  lock: 'M7 11V7a5 5 0 1 1 10 0v4M5 11h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2m7 4v2',
  refresh: 'M20 7v5h-5M4 17v-5h5m11 0a8 8 0 0 0-14-5m-2 5a8 8 0 0 0 14 5',
  copy: 'M8 8h13v13H8zM16 8V3H3v13h5',
  share: 'M12 16V3m-4 4 4-4 4 4M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7',
  edit: 'm14 5 5 5M4 20l4-.8L20 7a1.4 1.4 0 0 0 0-2l-1-1a1.4 1.4 0 0 0-2 0L4.8 16Z',
  trash: 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',
  download: 'M12 3v12m-4-4 4 4 4-4m-12 6v4h16v-4',
  filter: 'M4 7h16M7 12h10m-7 5h4',
  info: 'M12 11v5m0-8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  pause: 'M9 6v12m6-12v12',
  play: 'm8 5 12 7-12 7Z',
  link: 'M10 13a4 4 0 0 0 6 .2l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7m2.4 4.8a4 4 0 0 0-6-.2l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7',
  telegram: 'm22 3-4 18-6-4-3 3-1-6-6-3Zm-14 11 10-7-6 10',
};

export function svgPart(tag, attrs) {
  const node = document.createElementNS(svgNamespace, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export function icon(name, size = 20) {
  const svg = svgPart('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', 'stroke-width': name === 'more' ? 3 : 1.7,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  });
  svg.append(svgPart('path', { d: glyphs[name] ?? glyphs.info }));
  return svg;
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'dataset' || key === 'style') {
      Object.assign(node[key], value);
    } else if (key in node && !key.startsWith('aria') && !['list', 'form'].includes(key)) {
      node[key] = value;
    } else if (typeof value !== 'boolean' || value) {
      node.setAttribute(key, typeof value === 'boolean' ? '' : value);
    }
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function button(label, { className = '', icon: glyph, onClick, ...attrs } = {}) {
  return el('button', { type: 'button', className: `button ${className}`.trim(), onClick, ...attrs },
    glyph ? icon(glyph) : null, label);
}

export function empty(title, detail, glyph = 'food', titleTag = 'h2') {
  return el('div', { className: 'empty' },
    el('span', { className: 'empty-icon' }, icon(glyph, 24)),
    el(titleTag, {}, title),
    detail ? el('p', {}, detail) : null);
}

export function skeleton(count = 4) {
  return el('div', { className: 'skeleton', role: 'status', 'aria-label': 'Loading' },
    Array.from({ length: count }, () => el('div', { className: 'skeleton-row' },
      el('span', { className: 'skeleton-avatar' }), el('span', { className: 'skeleton-line' }))));
}

export function field(label, input) {
  return el('label', { className: 'field' }, el('span', {}, label), input);
}

export function debounce(fn, ms = 250) {
  let timer;
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

let activeSheet;

export function closeSheet() {
  activeSheet?.close();
}

export function openSheet(title, content, { submit, submitLabel = 'Save' } = {}) {
  closeSheet();
  const tg = telegram();
  const nativeMain = tg?.initData && submit ? tg.MainButton : null;
  const nativeBack = tg?.initData ? tg.BackButton : null;
  const sheetTitle = el('h2', { id: 'sheet-title' }, title);
  const closeButton = button(null, { icon: 'close', 'aria-label': 'Close', className: 'button--icon' });
  const submitButton = submit ? button(submitLabel, { className: 'button--primary sheet-submit', onClick: submit }) : null;
  const dialog = el('dialog', { className: 'sheet', 'aria-labelledby': sheetTitle.id },
    el('div', { className: 'sheet-panel' },
      el('div', { className: 'sheet-handle', 'aria-hidden': 'true' }),
      el('div', { className: 'sheet-heading' }, sheetTitle, closeButton),
      el('div', { className: 'sheet-content' }, content),
      submitButton));

  const finish = () => {
    if (activeSheet?.dialog !== dialog) return;
    activeSheet = null;
    nativeBack?.offClick(close);
    nativeBack?.hide();
    nativeMain?.offClick(submit);
    nativeMain?.hide();
    dialog.remove();
  };
  const close = () => {
    dialog.close();
    finish();
  };
  const setBusy = (busy) => {
    if (!submitButton || activeSheet?.dialog !== dialog) return;
    submitButton.disabled = busy;
    submitButton.textContent = busy ? 'Working…' : submitLabel;
    if (busy) nativeMain?.disable();
    else nativeMain?.enable();
  };
  activeSheet = { close, dialog, setBusy };
  closeButton.addEventListener('click', close);
  dialog.addEventListener('close', finish);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  document.body.append(dialog);
  dialog.showModal();
  nativeBack?.onClick(close);
  nativeBack?.show();
  nativeMain?.setText(submitLabel);
  nativeMain?.enable();
  nativeMain?.onClick(submit);
  nativeMain?.show();
  return activeSheet;
}

export const today = (now = Date.now()) => new Date(now + 19_800_000).toISOString().slice(0, 10);

export const shiftDate = (day, amount) => {
  const value = new Date(`${day}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
};

const shortDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
});
const fullMonth = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function formatDate(date) {
  const value = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(value.getTime())) return '—';
  const parts = Object.fromEntries(shortDate.formatToParts(value).map((part) => [part.type, part.value]));
  return `${parts.weekday}, ${parts.day} ${parts.month}`;
}

export function formatMonth(month) {
  const value = new Date(`${month}-01T00:00:00Z`);
  return Number.isNaN(value.getTime()) ? '—' : fullMonth.format(value);
}

export function avatar(person, attrs = {}) {
  const names = person.name.trim().split(/\s+/u);
  const initials = names.slice(0, 2).map((name) => Array.from(name)[0]).join('').toLocaleUpperCase();
  const palette = (person.id ?? Array.from(person.name).length) % 6;
  return el('span', { className: `avatar avatar--${palette}`, 'aria-hidden': 'true', ...attrs }, initials);
}
