import { metric } from '../admin-ui.js';
import { button, el, empty, field, formatDate, formatMonth, skeleton, svgPart, today } from '../ui.js';

function renderChart(month, perDay) {
  const start = new Date(`${month}-01T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() + 1, 0);
  const days = start.getUTCDate();
  const totals = new Map(perDay.map(({ date, count }) => [date, Number(count)]));
  const data = Array.from({ length: days }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`;
    return { date, day: index + 1, count: totals.get(date) ?? 0 };
  });
  const max = Math.max(1, ...data.map(({ count }) => count));
  const axis = 114;
  const maxHeight = 94;
  const left = 28;
  const step = (440 - left) / days;
  const width = Math.min(14, step - 3);
  const svg = svgPart('svg', { viewBox: '0 0 444 139', role: 'img', 'aria-label': `Daily food days in ${formatMonth(month)}` });

  const label = (content, x, y, anchor = 'middle') => {
    const node = svgPart('text', { x, y, class: 'chart-text', 'text-anchor': anchor, 'aria-hidden': 'true' });
    node.textContent = content;
    return node;
  };
  svg.append(svgPart('line', { x1: left, x2: 442, y1: axis - maxHeight, y2: axis - maxHeight, class: 'chart-grid' }),
    svgPart('line', { x1: left, x2: 442, y1: axis, y2: axis, class: 'chart-grid' }),
    label(max, left - 5, axis - maxHeight + 4, 'end'), label(0, left - 5, axis + 4, 'end'));
  for (const { date, day, count } of data) {
    const height = count ? Math.max(3, maxHeight * count / max) : 2;
    const x = left + (day - 0.5) * step;
    const bar = svgPart('rect', {
      x: x - width / 2, y: axis - height, width, height, rx: 2, class: count ? 'chart-bar' : 'chart-bar--empty',
    });
    const tooltip = svgPart('title', {});
    tooltip.textContent = `${formatDate(date)}: ${count} ${count === 1 ? 'food day' : 'food days'}`;
    bar.append(tooltip);
    svg.append(bar);
    if (day === 1 || day % 5 === 0) svg.append(label(day, x, 132));
  }

  return el('section', { className: 'card admin-chart', 'aria-labelledby': 'food-chart-heading' },
    el('h2', { id: 'food-chart-heading', className: 'admin-chart-heading' }, 'Food days by date'), svg,
    el('p', { className: 'admin-chart-legend' }, formatMonth(month)));
}

function ranking(rows) {
  return el('section', { className: 'admin-actions', 'aria-labelledby': 'food-ranking-heading' },
    el('h2', { id: 'food-ranking-heading', className: 'section-title' }, 'Top eaters'),
    rows.length ? el('ol', { className: 'admin-list admin-ranking' }, rows.map((row, index) =>
      el('li', { className: 'admin-row' },
        el('span', { className: 'admin-rank', 'aria-hidden': 'true' }, String(index + 1)),
        el('strong', {}, row.name),
        el('small', {}, `${row.total} ${row.total === 1 ? 'day' : 'days'}`))))
      : empty('No top eaters yet', 'Mark some food days to start the list.', 'stats'));
}

export default function adminStats(target, app) {
  app.setTitle('Stats');
  let request = 0;
  let disposed = false;
  const currentMonth = today().slice(0, 7);
  const month = el('input', { type: 'month', value: currentMonth, placeholder: 'YYYY-MM', pattern: '[0-9]{4}-(0[1-9]|1[0-2])' });
  const view = el('div', { className: 'admin-stack' });
  target.append(el('div', { className: 'admin-stack' }, field('Report month (IST)', month), view));

  async function load(fresh = false) {
    if (disposed) return;
    const token = ++request;
    const selectedMonth = month.value || currentMonth;
    view.replaceChildren(skeleton(4));
    view.setAttribute('aria-busy', 'true');
    try {
      const stats = await app.query('adminDashboard', { month: selectedMonth }, { fresh });
      if (disposed || token !== request) return;
      const total = metric(stats.foodDays, 'Food days · all time', true);
      total.classList.add('admin-metric--wide');
      view.replaceChildren(el('div', { className: 'admin-metrics' }, total,
        metric(stats.people, 'People'), metric(stats.records, 'Records'),
        metric(stats.todayCount, 'Fed today'), metric(stats.monthCount, `Food days · ${formatMonth(stats.month)}`)),
      renderChart(stats.month, stats.perDay), ranking(stats.topEaters));
    } catch (error) {
      if (disposed || token !== request) return;
      app.error(error);
      view.replaceChildren(empty('Couldn’t load stats', 'Give it another try.', 'stats'),
        button('Retry', { className: 'button--quiet admin-load-more', onClick: () => load(true) }));
    } finally {
      if (!disposed && token === request) view.removeAttribute('aria-busy');
    }
  }

  month.addEventListener('change', () => load());
  load();
  return () => { disposed = true; };
}
