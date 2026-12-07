import { button, el, empty, icon, openSheet, skeleton } from './ui.js';
import './admin.css';

export const pageSize = 30;

export function searchField(label) {
  const input = el('input', { type: 'search', 'aria-label': label, placeholder: label });
  return { input, node: el('div', { className: 'admin-search' }, icon('search', 17), input) };
}

export function metric(value, label, featured = false) {
  return el('div', { className: `admin-metric${featured ? ' admin-metric--featured' : ''}` },
    el('strong', {}, String(value ?? 0)), el('span', {}, label));
}

export function pagedList(app, { load, row, whenEmpty, onPage }) {
  let count = 0;
  let request = 0;
  let disposed = false;
  const rows = el('div', { className: 'admin-list' });
  const more = button('Load more', {
    className: 'button button--quiet admin-load-more', onClick: () => read(false),
  });
  const node = el('div', { className: 'admin-list' }, rows, more);
  more.hidden = true;

  async function read(reset, fresh = false) {
    if (disposed) return;
    const token = ++request;
    if (reset) {
      count = 0;
      rows.replaceChildren(skeleton(3));
      more.hidden = true;
    }
    node.setAttribute('aria-busy', 'true');
    more.disabled = true;
    more.textContent = 'Loading…';
    try {
      const response = await load(count, fresh);
      if (disposed || token !== request) return;
      const items = response.items.map(row);
      if (reset) rows.replaceChildren(...items);
      else rows.append(...items);
      count += items.length;
      if (!count) rows.replaceChildren(whenEmpty());
      more.hidden = !response.hasMore;
      onPage?.(response, reset);
    } catch (error) {
      if (disposed || token !== request) return;
      app.error(error);
      if (reset) {
        rows.replaceChildren(empty('Couldn’t load this list', 'Give it another try.'),
          button('Retry', { className: 'button button--quiet admin-load-more', onClick: () => read(true, true) }));
      }
    } finally {
      if (!disposed && token === request) {
        node.removeAttribute('aria-busy');
        more.disabled = false;
        more.textContent = 'Load more';
      }
    }
  }

  return { node, refresh: (fresh = false) => read(true, fresh), dispose: () => { disposed = true; } };
}

export function formSheet(app, { title, label, fields, save, onSaved }) {
  let saving = false;
  const form = el('form', { className: 'admin-form' }, ...fields,
    el('button', { type: 'submit', hidden: true }, label));
  const sheet = openSheet(title, form, { submit: () => form.requestSubmit(), submitLabel: label });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    form.setAttribute('aria-busy', 'true');
    sheet.setBusy?.(true);
    try {
      const result = await save();
      if (result === false) return;
      const wasOpen = sheet.dialog.open;
      if (wasOpen) sheet.close();
      await onSaved?.(result, wasOpen);
    } catch (error) {
      app.error(error);
    } finally {
      saving = false;
      form.removeAttribute('aria-busy');
      if (sheet.dialog.open) sheet.setBusy?.(false);
    }
  });
  return sheet;
}
