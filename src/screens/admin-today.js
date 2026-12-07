import { copy } from '../copy.js';
import { errorCode } from '../api.js';
import {
  avatar, button, debounce, el, empty, formatDate, icon, openSheet, shiftDate, skeleton, svgPart, today,
} from '../ui.js';

function plateIcon() {
  const plate = svgPart('svg', { viewBox: '0 0 174 158', class: 'plate-art', 'aria-hidden': 'true' });
  const parts = [
    ['circle', { cx: 87, cy: 79, r: 60, fill: '#FDE9C5' }],
    ['circle', { cx: 87, cy: 79, r: 49, fill: '#F9D49E', stroke: '#FFF5DA', 'stroke-width': 2 }],
    ['circle', { cx: 87, cy: 79, r: 39, fill: '#F7C780' }],
    ['path', { d: 'M72 69c5-11 16-10 19-1 4 13-8 22-18 17-6-4-5-11-1-16Z', fill: '#FFF3D5' }],
    ['path', { d: 'M83 88c3-6 9-10 16-9 9 2 7 14 1 19-7 5-20-1-17-10Z', fill: '#FFF3D5' }],
    ['path', { d: 'M70 81c0-14 8-21 16-23 4-1 7 0 8 4-7 2-12 7-13 14-2 8-14 10-11 5Z', fill: '#DD7653' }],
    ['path', { d: 'M70 97c-7 1-12-5-12-11 7-2 12 1 12 11Zm1 0c0-7 7-11 13-9-1 8-7 11-13 9Zm-4-6c-3-1-7-5-7-11 6 0 9 4 7 11Z', fill: '#4A6742' }],
    ['path', { d: 'M102 66c-2-9 5-13 13-11 1 8-4 14-13 11Zm5 4c2-7 7-8 12-5-1 5-6 8-12 5Z', fill: '#56744A' }],
    ['path', { d: 'M57 69c2-7 8-9 14-8m34 33c4-2 9-4 13-10', fill: 'none', stroke: '#BE6A43', 'stroke-width': 2, 'stroke-linecap': 'round' }],
    ['circle', { cx: 109, cy: 79, r: 3, fill: '#B8452F' }],
    ['circle', { cx: 114, cy: 75, r: 2, fill: '#B8452F' }],
    ['path', { d: 'M153 25v14m-7-7h14M22 111v10m-5-5h10M151 114v10m-5-5h10', stroke: '#FFD8A6', 'stroke-width': 2, 'stroke-linecap': 'round' }],
    ['circle', { cx: 25, cy: 34, r: 2.5, fill: '#FFD8A6' }],
    ['circle', { cx: 144, cy: 138, r: 2.5, fill: '#FFD8A6' }],
  ];
  for (const [tag, attrs] of parts) plate.append(svgPart(tag, attrs));
  return plate;
}

export default function adminToday(target, app) {
  app.setTitle('Today’s table');
  let active = true;
  let date = today();
  let search = '';
  let food = { name: 'Lunch', emoji: '🍱' };
  let board;
  let latestRequest = 0;
  let hasPickedFood = false;
  const pending = new Map();
  const list = el('div', { className: 'roster' }, skeleton());
  const count = el('strong');
  const heroLabel = el('span', { className: 'hero-label' });
  const meter = el('progress', { className: 'hero-progress', max: 1, 'aria-label': 'People served' });
  const dateText = el('span');
  const dateInput = el('input', {
    type: 'date', className: 'date-input', 'aria-label': 'Choose date', value: date,
    min: '0001-01-01', max: '9999-12-31',
  });
  const dateButton = el('label', { className: 'date-value' }, icon('calendar', 18), dateText, dateInput);
  const pickerButton = button(null, {
    className: 'food-picker',
    'aria-label': 'Choose food',
    onClick: chooseFood,
  });
  const sectionTitle = el('h2', { id: 'roster-title', className: 'section-title' }, 'People');
  const rosterCount = el('span', { className: 'roster-count', hidden: true });
  const filter = el('input', { type: 'search', placeholder: 'Search people', 'aria-label': 'Search people', maxlength: 80 });
  const searchLater = debounce(() => {
    search = filter.value.trim();
    void load();
  });

  filter.addEventListener('input', searchLater);
  dateInput.addEventListener('change', () => {
    if (dateInput.value) setDate(dateInput.value);
    else dateInput.value = date;
  });
  target.append(
    el('div', { className: 'date-nav', role: 'group', 'aria-label': 'Check-in date' },
      button(null, { icon: 'left', className: 'button--icon', 'aria-label': 'Previous day', onClick: () => setDate(shiftDate(date, -1)) }),
      dateButton,
      button(null, { icon: 'right', className: 'button--icon', 'aria-label': 'Next day', onClick: () => setDate(shiftDate(date, 1)) })),
    el('div', { className: 'counter-hero' },
      el('div', { className: 'hero-main' },
        el('div', { className: 'hero-kicker' }, icon('heart', 15), 'Meals shared'),
        count,
        heroLabel,
        meter),
      plateIcon()),
    el('section', { className: 'roster-section', 'aria-labelledby': sectionTitle.id },
      el('div', { className: 'roster-heading' },
        el('div', { className: 'roster-heading-label' }, sectionTitle, rosterCount),
        pickerButton),
      el('label', { className: 'search-field' }, icon('search', 18), filter),
      list),
  );

  updateDate();
  updateFood();
  drawCounter();
  void load();
  void app.query('adminFoods', { limit: 30, offset: 0 }).then((response) => {
    if (!active || hasPickedFood) return;
    const options = response.items.filter((item) => item.isActive);
    food = options.find((item) => item.name === food.name) ?? options[0] ?? food;
    updateFood();
  }).catch(() => {});

  function updateDate() {
    dateInput.value = date;
    dateText.textContent = date === today() ? `Today · ${formatDate(date)}` : formatDate(date);
  }

  function setDate(value) {
    if (date === value || !/^\d{4}-\d{2}-\d{2}$/u.test(value) || value < dateInput.min || value > dateInput.max) {
      dateInput.value = date;
      return;
    }
    date = value;
    updateDate();
    void load();
  }

  function updateFood() {
    pickerButton.setAttribute('aria-label', `Choose food, ${food.name}`);
    pickerButton.replaceChildren(el('span', { 'aria-hidden': 'true' }, food.emoji || '🍱'), food.name, icon('down', 15));
  }

  function drawCounter() {
    const total = board?.total;
    const changes = [...pending.values()].filter((entry) => entry.date === date);
    const change = changes.reduce((sum, entry) => {
      const current = board?.items.find((item) => item.id === entry.person.id)?.marked ?? entry.person.marked;
      return sum + Number(entry.marked) - Number(current);
    }, 0);
    const fed = total == null ? null : Math.min(total, Math.max(0, board.markedCount + change));
    count.textContent = total == null ? '—' : fed.toLocaleString('en-IN');
    heroLabel.textContent = total == null ? 'people served' : `of ${total} served ${date === today() ? 'today' : 'that day'}`;
    meter.value = total ? fed / total : 0;
    meter.setAttribute('aria-valuetext', total == null ? 'Loading' : `${fed} of ${total} people served`);
    rosterCount.textContent = total ?? '';
    rosterCount.hidden = total == null;
  }

  function drawRoster(focusedId) {
    drawCounter();
    if (!board) {
      list.replaceChildren(skeleton());
      return;
    }
    if (board.items.length === 0) {
      const message = search ? empty('No matches', 'Try a different name.', 'search') :
        empty('Nobody added yet', copy.emptyToday, 'people');
      if (!search) message.append(button('Add person', { icon: 'plus', className: 'button--primary', onClick: () => app.go('people') }));
      list.replaceChildren(message);
      return;
    }

    const rows = board.items.map((person) => {
      const current = pending.get(`${date}/${person.id}`);
      const marked = current?.marked ?? person.marked;
      const meal = current?.marked ? current.food.name : person.foodName;
      const detail = marked && meal ? meal
        : person.lastReceivedDate ? `Last shared ${formatDate(person.lastReceivedDate)}` : 'No food days yet';
      return el('button', {
        type: 'button', className: `person-row${marked ? ' person-row--marked' : ''}`,
        'aria-pressed': String(marked), 'aria-busy': current ? 'true' : undefined,
        dataset: { personId: String(person.id) },
        onClick: () => changeMark(person),
      },
      avatar(person),
      el('span', { className: 'person-copy' },
        el('strong', {}, person.name),
        el('span', {}, detail)),
      el('span', { className: 'person-check', 'aria-hidden': 'true' }, icon(marked ? 'check' : 'plus', 18)));
    });
    if (board.hasMore) rows.push(button('Load more', { className: 'button--quiet load-more', onClick: (event) => {
      event.currentTarget.disabled = true;
      void load({ append: true });
    } }));
    list.replaceChildren(...rows);
    if (focusedId !== undefined) list.querySelector(`[data-person-id="${focusedId}"]`)?.focus({ preventScroll: true });
  }

  async function load({ append = false, preserve = false, fresh = false } = {}) {
    const request = ++latestRequest;
    const offset = append ? board.items.length : 0;
    const keep = (append || preserve) && board;
    if (!keep) {
      board = undefined;
      drawRoster();
    }
    try {
      const result = await app.query('adminTodayBoard', { date, ...(search ? { q: search } : {}), limit: 30, offset }, { fresh });
      if (!active || request !== latestRequest) return;
      board = append ? { ...result, items: [...board.items, ...result.items] } : result;
      drawRoster();
    } catch (error) {
      if (!active || request !== latestRequest) return;
      if (keep) drawRoster();
      else list.replaceChildren(button('Retry loading people', { icon: 'refresh', onClick: () => load({ fresh: true }) }));
      app.error(error);
    }
  }

  async function changeMark(person, selectedFood = food) {
    const selectedDate = date;
    const key = `${selectedDate}/${person.id}`;
    if (pending.has(key)) return;
    const marked = !person.marked;
    const originalBoard = board;
    pending.set(key, { date: selectedDate, food: selectedFood, marked, person });
    drawRoster(person.id);
    app.haptic();

    try {
      const result = await app.mutate('adminToggleDay', { userId: person.id, date: selectedDate, foodName: selectedFood.name, marked });
      pending.delete(key);
      if (active && selectedDate === date && board === originalBoard) {
        board.markedCount += Number(result.marked) - Number(person.marked);
        board.items = board.items.map((item) => item.id === person.id ? {
          ...item,
          marked: result.marked,
          foodName: result.order?.foodName,
          foodEmoji: result.order?.foodEmoji,
          lastReceivedDate: result.marked ? selectedDate : item.lastReceivedDate === selectedDate ? null : item.lastReceivedDate,
        } : item);
        drawRoster(person.id);
      } else if (active && selectedDate === date) {
        void load({ preserve: true, fresh: true });
      }
      app.haptic('success');
      const action = result.undoId ? async () => {
        await app.mutate('adminUndo', { orderId: result.undoId, undoToken: result.undoToken });
        app.notify(result.marked ? copy.markUndone : copy.plateReturned);
        if (active && selectedDate === date) await load({ preserve: true, fresh: true });
      } : result.marked && result.order?.id ? async () => {
        await app.mutate('adminDeleteOrder', { orderId: result.order.id });
        app.notify(copy.markUndone);
        if (active && selectedDate === date) await load({ preserve: true, fresh: true });
      } : undefined;
      app.notify(result.marked ? copy.marked(person.name) : copy.unmarked, { action });
    } catch (error) {
      pending.delete(key);
      if (active && selectedDate === date) drawRoster(person.id);
      if (error?.type === 'ENDPOINT_ERROR' || errorCode(error) === 'UNAUTHORIZED') {
        app.error(error);
        return;
      }
      app.error(error, { label: 'Retry', action: async () => {
        if (active && selectedDate === date && board?.items.some((item) => item.id === person.id && item.marked === person.marked)) {
          await changeMark(person, selectedFood);
        } else {
          const response = await app.mutate('adminToggleDay', { userId: person.id, date: selectedDate, foodName: selectedFood.name, marked });
          app.notify(response.marked ? copy.marked(person.name) : copy.unmarked);
          if (active && selectedDate === date) await load({ preserve: true, fresh: true });
        }
      } });
    }
  }

  function chooseFood() {
    const rows = el('div', { className: 'food-options' }, skeleton(3));
    const picker = openSheet('What’s on the menu?', rows);
    let foods = [];

    async function loadFoods() {
      const more = rows.querySelector('.load-more');
      if (more) more.disabled = true;
      try {
        const result = await app.query('adminFoods', { limit: 30, offset: foods.length });
        if (!picker.dialog.open) return;
        foods = [...foods, ...result.items];
        const choices = foods.filter((item) => item.isActive);
        const buttons = choices.map((item) => button(item.name, {
          className: 'food-option',
          'aria-pressed': String(item.name === food.name),
          onClick: () => {
            food = item;
            hasPickedFood = true;
            updateFood();
            picker.close();
            app.haptic();
          },
        }));
        for (const [index, foodButton] of buttons.entries()) {
          foodButton.prepend(el('span', { 'aria-hidden': 'true' }, choices[index].emoji || '🍱'));
        }
        if (choices.length === 0 && !result.hasMore) {
          buttons.push(button('🍱 Lunch', { className: 'food-option', onClick: () => {
            food = { name: 'Lunch', emoji: '🍱' };
            hasPickedFood = true;
            updateFood();
            picker.close();
          } }));
        }
        if (result.hasMore) buttons.push(button('Load more', { className: 'button--quiet load-more', onClick: loadFoods }));
        rows.replaceChildren(...buttons);
      } catch (error) {
        app.error(error);
        if (picker.dialog.open) rows.replaceChildren(button('Retry loading foods', { icon: 'refresh', onClick: loadFoods }));
      }
    }

    void loadFoods();
  }

  return () => {
    active = false;
    searchLater.cancel();
  };
}
