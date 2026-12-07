import { formSheet, metric, pageSize, pagedList, searchField } from '../admin-ui.js';
import { copy } from '../copy.js';
import { avatar, button, debounce, el, empty, field, formatDate, openSheet } from '../ui.js';

function accessLabel(person) {
  if (person.status === 'INACTIVE') return 'Paused';
  return person.linked ? 'Linked to Telegram' : 'Invite pending';
}

function personRow(person, onClick) {
  return el('button', { type: 'button', className: 'admin-row', onClick },
    avatar(person),
    el('span', { className: 'admin-row-copy' },
      el('strong', {}, person.name),
      el('small', { className: person.status === 'INACTIVE' ? 'admin-row-paused' : '' }, accessLabel(person))),
    el('span', { className: 'admin-row-tally' },
      el('strong', {}, `${person.total ?? 0} ${(person.total ?? 0) === 1 ? 'day' : 'days'}`),
      el('small', {}, `${person.thisMonth ?? 0} this month`)));
}

function foodDay(order) {
  return el('article', { className: 'admin-row' },
    el('span', { className: 'admin-food-icon', 'aria-hidden': 'true' }, order.foodEmoji || '🍱'),
    el('div', { className: 'admin-row-copy' },
      el('strong', {}, order.foodName),
      el('small', {}, formatDate(order.orderDate)),
      order.notes ? el('small', { className: 'admin-note' }, order.notes) : null),
    order.status === 'SKIPPED' ? el('small', {}, 'Skipped') : null);
}

function showInvite(app, person, inviteLink) {
  const link = el('input', { type: 'text', value: inviteLink, readOnly: true, className: 'admin-invite-link' });
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent('Open your Food Tracker 🍱')}`;
  const content = el('div', { className: 'admin-form' },
    el('p', {}, copy.invite(person.name)),
    field('Single-use invite link', link),
    el('div', { className: 'admin-action-row' },
      button('Share', { className: 'button button--primary', onClick: () => {
        const telegram = window.Telegram?.WebApp;
        if (telegram?.initData && telegram.openTelegramLink) telegram.openTelegramLink(shareUrl);
        else window.open(shareUrl, '_blank', 'noopener,noreferrer');
      } }),
      button('Copy link', { className: 'button button--quiet', onClick: async () => {
        try {
          await navigator.clipboard.writeText(inviteLink);
          app.haptic('success');
          app.notify('Invite link copied');
        } catch {
          link.focus();
          link.select();
          app.notify('Invite link selected. Copy it to share.');
        }
      } })));
  openSheet('Telegram invite', content);
}

function editPerson(app, person, onChange) {
  const name = el('input', {
    type: 'text', value: person?.name ?? '', required: true, maxLength: 60, autocomplete: 'off',
  });
  const note = el('textarea', { maxLength: 500, rows: 3 }, person?.note ?? '');
  formSheet(app, {
    title: person ? 'Edit person' : 'Add person',
    label: person ? 'Save changes' : 'Create invite',
    fields: [field('Name', name), field('Note (optional)', note)],
    save: () => {
      const data = { name: name.value.trim(), note: note.value.trim() };
      return person ? app.mutate('adminUpdateUser', { userId: person.id, ...data }) : app.mutate('adminCreateUser', data);
    },
    onSaved: async (result, wasOpen) => {
      app.haptic('success');
      onChange();
      if (!wasOpen) return;
      if (person) app.notify('Person updated');
      else showInvite(app, result.user, result.inviteLink);
    },
  });
}

function showDetail(app, person, onChange) {
  const summary = el('div', { className: 'admin-actions' });
  let sheet;
  const history = pagedList(app, {
    load: (offset, fresh) => app.query('adminUserDetail', { userId: person.id, limit: pageSize, offset }, { fresh }),
    row: foodDay,
    whenEmpty: () => empty('No food records yet', copy.emptyHistory),
    onPage: ({ user, stats }, reset) => {
      if (!reset || !sheet.dialog.open) return;
      const paused = user.status === 'INACTIVE';
      const statusButton = button(paused ? 'Activate access' : 'Pause access', {
        className: `button button--quiet${paused ? '' : ' admin-action-danger'}`,
        onClick: async () => {
          statusButton.disabled = true;
          try {
            if (!paused && !await app.confirm(`Pause ${user.name}’s access? Their food history will stay saved.`)) return;
            await app.mutate('adminUpdateUser', { userId: user.id, status: paused ? 'ACTIVE' : 'INACTIVE' });
            app.haptic('success');
            app.notify(paused ? 'Access activated' : 'Access paused');
            onChange();
            history.refresh();
          } catch (error) {
            app.error(error);
          } finally {
            statusButton.disabled = false;
          }
        },
      });
      const regenerate = button('Regenerate invite', { className: 'button button--quiet', onClick: async () => {
        regenerate.disabled = true;
        try {
          if (!await app.confirm('Create a fresh invite? The previous link will expire.')) return;
          const { inviteLink } = await app.mutate('adminRegenInvite', { userId: user.id });
          app.haptic('success');
          onChange();
          if (sheet.dialog.open) showInvite(app, user, inviteLink);
        } catch (error) {
          app.error(error);
        } finally {
          regenerate.disabled = false;
        }
      } });
      summary.replaceChildren(
        el('p', { className: 'muted' }, accessLabel(user)),
        ...(user.note ? [el('p', { className: 'admin-note' }, user.note)] : []),
        el('div', { className: 'admin-metrics' },
          metric(stats.total, 'Food days', true), metric(stats.thisMonth, 'This month'),
          metric(stats.lastMonth, 'Last month'),
          el('div', { className: 'admin-metric' },
            el('b', {}, stats.lastFoodDate ? formatDate(stats.lastFoodDate) : 'No food days yet'),
            el('span', {}, 'Last food day'))),
        el('div', { className: 'admin-action-row' },
          button('Edit details', { className: 'button button--quiet', onClick: () => editPerson(app, user, onChange) }),
          statusButton,
          !user.linked && !paused && user.inviteLink ? button('Share invite', {
            className: 'button button--quiet', onClick: () => showInvite(app, user, user.inviteLink),
          }) : null,
          !user.linked && !paused ? regenerate : null));
    },
  });
  sheet = openSheet(person.name, el('div', { className: 'admin-stack' }, summary,
    el('h3', { className: 'section-title' }, 'Food history'), history.node));
  sheet.dialog.addEventListener('close', history.dispose, { once: true });
  history.refresh();
}

export default function adminPeople(target, app) {
  app.setTitle('People');
  let status = '';
  let q = '';
  const search = searchField('Search people');
  const list = pagedList(app, {
    load: (offset, fresh) => app.query('adminListUsers', {
      limit: pageSize, offset, ...(q && { q }), ...(status && { status }),
    }, { fresh }),
    row: (person) => personRow(person, () => showDetail(app, person, list.refresh)),
    whenEmpty: () => q || status
      ? empty('No matching people', 'Try a different search or status.', 'people')
      : empty('No one at the table yet', 'Add a person to make their Telegram invite.', 'people'),
  });
  const statusOptions = [['', 'All'], ['ACTIVE', 'Active'], ['INACTIVE', 'Paused']];
  const filters = statusOptions.map(([value, label]) => el('button', {
    type: 'button', 'aria-pressed': String(status === value), onClick: () => {
      status = value;
      filters.forEach((filter, index) => filter.setAttribute('aria-pressed', String(statusOptions[index][0] === status)));
      list.refresh();
    },
  }, label));
  search.input.maxLength = 100;
  const onSearch = debounce(() => {
    q = search.input.value.trim();
    list.refresh();
  });
  search.input.addEventListener('input', onSearch);
  target.append(el('div', { className: 'admin-stack' },
    el('div', { className: 'admin-page-actions' }, button('Add person', {
      className: 'button button--primary', icon: 'plus', onClick: () => editPerson(app, null, list.refresh),
    })),
    el('div', { className: 'admin-filters' }, search.node,
      el('div', { className: 'admin-segments', role: 'group', 'aria-label': 'Access status' }, ...filters)),
    list.node));
  list.refresh();
  return () => {
    onSearch.cancel();
    list.dispose();
  };
}
