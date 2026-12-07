import { copy } from '../copy.js';
import { button, el, empty, formatDate, formatMonth, skeleton } from '../ui.js';

export default function userHistory(target, app) {
  app.setTitle('Your history');
  let items = [];
  let hasMore = false;
  let active = true;
  let loading = false;

  function draw() {
    if (!items.length) {
      target.replaceChildren(empty('The plate is clean', copy.emptyHistory, 'history'));
      return;
    }
    const groups = new Map();
    for (const item of items) {
      const month = item.orderDate.slice(0, 7);
      if (!groups.has(month)) groups.set(month, []);
      groups.get(month).push(item);
    }
    target.replaceChildren(...Array.from(groups, ([month, orders]) =>
      el('section', { className: 'history-month', 'aria-label': formatMonth(month) },
        el('h2', { className: 'section-title' }, formatMonth(month)),
        ...orders.map((order) => el('article', { className: 'card history-card' },
          el('span', { className: 'history-emoji', 'aria-hidden': 'true' }, order.foodEmoji || '🍱'),
          el('div', { className: 'history-detail' },
            el('h3', {}, order.foodName),
            el('time', { dateTime: order.orderDate }, formatDate(order.orderDate)),
            order.notes ? el('p', {}, order.notes) : null),
          order.status === 'SKIPPED' ? el('span', { className: 'status-chip' }, 'Skipped') : null)))));
    if (hasMore) target.append(button('Load more', { className: 'button--quiet load-more', onClick: (event) => {
      event.currentTarget.disabled = true;
      void load();
    } }));
  }

  async function load() {
    if (loading) return;
    loading = true;
    try {
      const result = await app.query('myOrders', { limit: 30, offset: items.length });
      if (!active) return;
      items = [...items, ...result.items];
      hasMore = result.hasMore;
      draw();
    } catch (error) {
      if (!active) return;
      if (items.length) draw();
      else target.replaceChildren(button('Retry loading history', { icon: 'refresh', onClick: load }));
      app.error(error);
    } finally {
      loading = false;
    }
  }

  target.append(skeleton());
  void load();
  return () => { active = false; };
}
