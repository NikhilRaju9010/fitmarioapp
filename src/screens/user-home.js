import { copy } from '../copy.js';
import { button, el, formatDate, icon, skeleton } from '../ui.js';

const milestones = new Set([10, 25, 50, 100]);

export default function userHome(target, app) {
  const firstName = app.me.name?.trim().split(/\s+/u)[0];
  app.setTitle(firstName ? `Hi, ${firstName}` : 'Your food days');
  let active = true;

  function draw(stats) {
    target.replaceChildren(
      el('div', { className: 'counter-hero user-hero' },
        el('div', { className: 'hero-main' },
          el('div', { className: 'hero-kicker' }, icon('heart', 15), 'Shared with you'),
          el('strong', {}, stats.total.toLocaleString('en-IN')),
          el('span', { className: 'hero-label' }, stats.total === 1 ? 'food day' : 'food days')),
        el('span', { className: 'user-hero-icon', 'aria-hidden': 'true' }, '🍱')),
      el('div', { className: 'user-months' },
        stat('This month', stats.thisMonth),
        stat('Last month', stats.lastMonth)),
      stats.lastFoodDate
        ? el('div', { className: 'card last-food' },
          el('span', { className: 'empty-icon' }, icon('calendar', 20)),
          el('div', {}, el('small', {}, 'Last food day'), el('strong', {}, formatDate(stats.lastFoodDate))))
        : el('p', { className: 'muted user-note' }, copy.noFoodDays),
      milestones.has(stats.total) ? el('p', { className: 'user-note' }, copy.milestone(stats.total)) : null,
      button('View your history', { className: 'button--quiet user-history-link', icon: 'history', onClick: () => app.go('history') }));
  }

  function stat(label, number) {
    return el('div', { className: 'card month-stat' }, el('span', {}, label), el('strong', {}, number.toLocaleString('en-IN')));
  }

  async function refresh() {
    try {
      const stats = await app.query('myStats');
      if (active) draw(stats);
    } catch (error) {
      if (!active) return;
      if (!target.querySelector('.user-hero')) {
        target.replaceChildren(button('Retry loading food days', { icon: 'refresh', onClick: refresh }));
      }
      app.error(error);
    }
  }

  if (app.me.stats) draw(app.me.stats);
  else target.append(skeleton(3));
  void refresh();
  return () => { active = false; };
}
