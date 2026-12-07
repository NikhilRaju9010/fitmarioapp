import { version } from '../../package.json';
import { formSheet, pageSize, pagedList } from '../admin-ui.js';
import { copy } from '../copy.js';
import { button, el, empty, field } from '../ui.js';

function editFood(app, food, onChange) {
  const name = el('input', { type: 'text', required: true, value: food?.name ?? '', maxLength: 60 });
  const emoji = el('input', { type: 'text', value: food?.emoji ?? '🍱', maxLength: 15 });
  const order = el('input', { type: 'number', value: String(food?.sortOrder ?? 0), min: 0, max: 9999, step: 1 });
  const active = el('input', { type: 'checkbox', checked: food?.isActive ?? true });
  formSheet(app, {
    title: food ? 'Edit food' : 'Add food',
    label: food ? 'Save changes' : 'Add food',
    fields: [field('Name', name), field('Emoji (optional)', emoji), field('Sort order', order),
      el('label', { className: 'admin-check-field' }, active, 'Show in food pickers')],
    save: () => app.mutate('adminSaveFood', {
      ...(food && { foodId: food.id }), name: name.value.trim(), emoji: emoji.value.trim() || '🍱',
      isActive: active.checked, sortOrder: Number(order.value),
    }),
    onSaved: () => {
      app.haptic('success');
      app.notify(food ? 'Food updated' : 'Food added to the menu 🍱');
      onChange();
    },
  });
}

function exportRecords(app) {
  const from = el('input', { type: 'date' });
  const to = el('input', { type: 'date' });
  formSheet(app, {
    title: 'Export food records', label: 'Export CSV',
    fields: [el('p', { className: 'muted admin-sheet-note' }, 'Leave the dates blank to export all records.'),
      el('div', { className: 'admin-date-pair' }, field('From (optional)', from), field('To (optional)', to))],
    save: () => {
      if (from.value && to.value && from.value > to.value) {
        app.notify('Choose an end date on or after the start date.');
        to.focus();
        return false;
      }
      return app.mutate('adminExport', { ...(from.value && { from: from.value }), ...(to.value && { to: to.value }) });
    },
    onSaved: (result) => {
      app.haptic('success');
      app.notify(result.downloaded ? 'Backup downloaded 📦' : copy.exportSent);
    },
  });
}

function foodRow(food, onClick) {
  return el('button', { type: 'button', className: 'admin-row', onClick },
    el('span', { className: 'admin-food-icon', 'aria-hidden': 'true' }, food.emoji || '🍱'),
    el('span', { className: 'admin-row-copy' }, el('strong', {}, food.name),
      el('small', {}, food.isActive ? 'In the pick-list' : 'Hidden from pick-list')),
    el('small', {}, 'Edit'));
}

export default function adminMore(target, app) {
  app.setTitle('More');
  const list = pagedList(app, {
    load: (offset, fresh) => app.query('adminFoods', { limit: pageSize, offset }, { fresh }),
    row: (food) => foodRow(food, () => editFood(app, food, list.refresh)),
    whenEmpty: () => empty('The menu is empty', 'Add foods to pick them quickly on the Today board.', 'food'),
  });
  target.append(el('div', { className: 'admin-stack' },
    el('section', { className: 'admin-actions', 'aria-labelledby': 'foods-heading' },
      el('div', { className: 'admin-section-head' },
        el('h2', { id: 'foods-heading', className: 'section-title' }, 'Foods'),
        button('Add food', { className: 'button--primary', icon: 'plus', onClick: () => editFood(app, null, list.refresh) })),
      list.node),
    el('section', { className: 'card admin-settings-card', 'aria-labelledby': 'backup-heading' },
      el('h2', { id: 'backup-heading' }, 'Backups'),
      button('Export CSV to my Telegram', { className: 'button--quiet', icon: 'download', onClick: () => exportRecords(app) })),
    el('p', { className: 'admin-version' }, `Food Tracker v${version}`)));
  list.refresh();
  return list.dispose;
}
