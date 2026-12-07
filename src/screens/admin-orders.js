import { formSheet, pageSize, pagedList, searchField } from '../admin-ui.js';
import { copy } from '../copy.js';
import { button, debounce, el, empty, field, formatDate, openSheet, today } from '../ui.js';

function appendOptions(app, select, load, option, moreLabel) {
  let offset = 0;
  const values = new Set(Array.from(select.children, (item) => item.value));
  const more = button(moreLabel, { className: 'button--quiet', onClick: read });
  more.hidden = true;

  async function read() {
    more.disabled = true;
    try {
      const { items, hasMore } = await load(offset);
      for (const item of items) {
        const child = option(item);
        if (!child || values.has(child.value)) continue;
        values.add(child.value);
        select.append(child);
      }
      offset += items.length;
      more.hidden = !hasMore;
      more.textContent = moreLabel;
    } catch (error) {
      app.error(error);
      more.hidden = false;
      more.textContent = 'Retry options';
    } finally {
      more.disabled = false;
    }
  }

  read();
  return more;
}

function personPicker(app, { order, required = false } = {}) {
  const select = el('select', { required },
    el('option', { value: '' }, required ? 'Choose a person' : 'All people'),
    order ? el('option', { value: String(order.userId) }, order.userName) : null);
  if (order) select.value = String(order.userId);
  const more = appendOptions(app, select,
    (offset) => app.query('adminListUsers', { limit: pageSize, offset, ...(required && { status: 'ACTIVE' }) }),
    (person) => el('option', { value: String(person.id) }, person.name), 'Load more people');
  return { select, node: el('div', { className: 'admin-picker' }, field('Person', select), more) };
}

function foodPicker(app, initialValue) {
  const input = el('input', {
    type: 'text', value: initialValue, required: true, maxLength: 60, list: 'record-foods', autocomplete: 'off',
  });
  const options = el('datalist', { id: 'record-foods' }, el('option', { value: 'Lunch' }, '🍱 Lunch'));
  const more = appendOptions(app, options, (offset) => app.query('adminFoods', { limit: pageSize, offset }),
    (food) => food.isActive ? el('option', { value: food.name }, `${food.emoji || '🍱'} ${food.name}`) : null,
    'Load more foods');
  return { input, node: el('div', { className: 'admin-picker' }, field('Food', input), options, more) };
}

function editRecord(app, order, onChange) {
  const person = personPicker(app, { order, required: true });
  const food = foodPicker(app, order?.foodName ?? 'Lunch');
  const date = el('input', { type: 'date', value: order?.orderDate ?? today(), required: true });
  const status = el('select', {},
    el('option', { value: 'RECEIVED' }, 'Received'), el('option', { value: 'SKIPPED' }, 'Skipped'));
  status.value = order?.status ?? 'RECEIVED';
  const notes = el('textarea', { maxLength: 500, rows: 3 }, order?.notes ?? '');
  formSheet(app, {
    title: order ? 'Edit record' : 'Add record',
    label: order ? 'Save changes' : 'Add record',
    fields: [person.node, food.node, field('Date (IST)', date), field('Status', status), field('Notes (optional)', notes)],
    save: async () => {
      const payload = {
        ...(order && { orderId: order.id }), userId: Number(person.select.value),
        orderDate: date.value, foodName: food.input.value.trim(), status: status.value, notes: notes.value.trim(),
      };
      try {
        return await app.mutate('adminSaveOrder', payload);
      } catch (error) {
        if ((error.parameters?.code ?? error.code) !== 'DUPLICATE') throw error;
        const name = person.select.selectedOptions[0]?.textContent ?? 'This person';
        if (!await app.confirm(copy.duplicate(name))) return false;
        return app.mutate('adminSaveOrder', { ...payload, force: true });
      }
    },
    onSaved: () => {
      app.haptic('success');
      app.notify(order ? 'Record updated' : 'Record added 🍱');
      onChange();
    },
  });
}

function recordDetails(app, order, onChange) {
  const remove = button('Remove record', {
    className: 'button--quiet admin-action-danger', icon: 'trash', onClick: async () => {
      remove.disabled = true;
      try {
        if (!await app.confirm(copy.deleteConfirm)) return;
        const { undoId, undoToken } = await app.mutate('adminDeleteOrder', { orderId: order.id });
        if (sheet.dialog.open) sheet.close();
        app.haptic('success');
        onChange();
        app.notify('Record removed', { label: 'Undo', action: async () => {
          try {
            await app.mutate('adminUndo', { orderId: undoId, ...(undoToken && { undoToken }) });
            app.haptic('success');
            onChange();
            app.notify('Record restored 🍱');
          } catch (error) {
            app.error(error);
          }
        } });
      } catch (error) {
        app.error(error);
      } finally {
        remove.disabled = false;
      }
    },
  });
  const sheet = openSheet(`${order.foodEmoji || '🍱'} ${order.foodName}`, el('div', { className: 'admin-form' },
    el('p', {}, `${order.userName} · ${formatDate(order.orderDate)}`),
    el('p', { className: 'muted' }, order.status === 'SKIPPED' ? 'Skipped' : 'Received'),
    order.notes ? el('p', { className: 'admin-note' }, order.notes) : null,
    el('div', { className: 'admin-action-row' },
      button('Edit record', { className: 'button--primary', icon: 'edit', onClick: () => editRecord(app, order, onChange) }),
      remove)));
}

function recordRow(order, onClick) {
  return el('button', { type: 'button', className: 'admin-row', onClick },
    el('span', { className: 'admin-food-icon', 'aria-hidden': 'true' }, order.foodEmoji || '🍱'),
    el('span', { className: 'admin-row-copy' },
      el('strong', {}, order.foodName),
      el('small', {}, `${order.userName} · ${formatDate(order.orderDate)}`),
      order.notes ? el('small', { className: 'admin-note admin-row-note' }, order.notes) : null),
    el('span', { className: 'admin-row-tally' }, el('small', {}, order.status === 'SKIPPED' ? 'Skipped' : 'Received')));
}

export default function adminOrders(target, app) {
  app.setTitle('History');
  let q = '';
  let filters = {};
  const list = pagedList(app, {
    load: (offset, fresh) => app.query('adminListOrders', { limit: pageSize, offset, ...filters, ...(q && { q }) }, { fresh }),
    row: (order) => recordRow(order, () => recordDetails(app, order, list.refresh)),
    whenEmpty: () => q || Object.keys(filters).length
      ? empty('No matching records', 'Try another search or date range.', 'history')
      : empty('No food records yet', copy.emptyHistory, 'history'),
  });
  const search = searchField('Search records');
  search.input.maxLength = 100;
  const onSearch = debounce(() => {
    q = search.input.value.trim();
    list.refresh();
  });
  search.input.addEventListener('input', onSearch);
  const from = el('input', { type: 'date' });
  const to = el('input', { type: 'date' });
  const person = personPicker(app);
  const summary = el('summary', {}, 'Filters');
  const form = el('form', { className: 'admin-filters', onSubmit: (event) => {
    event.preventDefault();
    if (from.value && to.value && from.value > to.value) {
      app.notify('Choose an end date on or after the start date.');
      to.focus();
      return;
    }
    filters = {
      ...(from.value && { from: from.value }), ...(to.value && { to: to.value }),
      ...(person.select.value && { userId: Number(person.select.value) }),
    };
    const count = Number(Boolean(from.value || to.value)) + Number(Boolean(person.select.value));
    summary.textContent = count ? `Filters (${count})` : 'Filters';
    list.refresh();
  } }, el('div', { className: 'admin-date-pair' }, field('From (IST)', from), field('To (IST)', to)), person.node,
  el('div', { className: 'admin-action-row' },
    button('Apply filters', { type: 'submit', className: 'button--quiet' }),
    button('Clear filters', { className: 'button--quiet', onClick: () => {
      form.reset();
      form.requestSubmit();
    } })));
  target.append(el('div', { className: 'admin-stack' },
    el('div', { className: 'admin-page-actions' }, button('Add record', {
      className: 'button--primary', icon: 'plus', onClick: () => editRecord(app, null, list.refresh),
    })),
    el('div', { className: 'admin-filters' }, search.node, el('details', { className: 'admin-disclosure' }, summary, form)),
    list.node));
  list.refresh();
  return () => {
    onSearch.cancel();
    list.dispose();
  };
}
