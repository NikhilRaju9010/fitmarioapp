import { monthIST, monthRange, prevMonth, shiftDate, todayIST } from '../tgcloud/lib/dates.js';

const today = todayIST();
const month = monthIST();
const previous = prevMonth(month);
const firstNames = ['Priya Sharma', 'Arjun Mehta', 'Neha Patel', 'Rahul Singh', 'Kavya Iyer', 'Rohan Das', 'Ananya Rao', 'Vikram Nair'];
const people = firstNames.map((name, index) => ({
  id: index + 1,
  name,
  note: index === 2 ? 'Prefers mild food' : null,
  status: index === 7 ? 'INACTIVE' : 'ACTIVE',
  linked: index !== 4,
  inviteLink: index === 4 ? 'https://t.me/FoodTrackerDemoBot?start=DEMOKAVYA4' : undefined,
}));
const foods = [
  { name: 'Lunch', emoji: '🍱' },
  { name: 'Veg biryani', emoji: '🍚' },
  { name: 'Idli & sambar', emoji: '🥣' },
  { name: 'Paneer rolls', emoji: '🌯' },
  { name: 'Masala chai', emoji: '☕' },
].map((food, index) => ({ ...food, id: index + 1, isActive: true, sortOrder: index }));

const orders = [];
function addExample(userId, orderDate, food, notes = null, status = 'RECEIVED') {
  orders.push({
    id: orders.length + 1, userId, orderDate, status, notes,
    foodName: food.name, foodEmoji: food.emoji, deletedAt: null,
  });
}

for (const id of [1, 3, 6]) addExample(id, today, foods[0]);
for (let userId = 1; userId <= people.length; userId++) {
  for (let day = 1; day <= 6; day++) {
    if ((day + userId) % 3 !== 0) {
      addExample(userId, shiftDate(today, -day), foods[(day + userId) % foods.length],
        userId === 1 && day === 1 ? 'Extra chutney on the side' : null);
    }
  }
  addExample(userId, previous + '-04', foods[userId % foods.length]);
  if (userId % 2 === 1) addExample(userId, previous + '-13', foods[1]);
}
addExample(2, today, foods[4], 'Out of office', 'SKIPPED');

let undoSequence = 0;
const role = new URLSearchParams(location.search).get('view') ?? 'admin';
const viewer = role === 'inactive' ? people.at(-1) : people[0];
const state = { admin: 'ADMIN', user: 'USER', inactive: 'INACTIVE', unregistered: 'NOT_REGISTERED' }[role] ?? 'ADMIN';

function fail(code, message) {
  throw Object.assign(new Error(message), { type: 'ENDPOINT_ERROR', parameters: { code } });
}
function lookup(items, id, description) {
  const item = items.find((entry) => entry.id === id);
  if (!item) fail('NOT_FOUND', description + ' was not found.');
  return item;
}
const live = (row) => row.deletedAt === null;
const received = (row) => live(row) && row.status === 'RECEIVED';
const search = (value, query) => !query || String(value ?? '').toLowerCase().includes(query.trim().toLowerCase());
const uniqueDays = (rows) => new Set(rows.map((row) => row.orderDate)).size;
const byDate = (a, b) => b.orderDate.localeCompare(a.orderDate) || b.id - a.id;
const byName = (a, b) => a.name.localeCompare(b.name) || a.id - b.id;
const orderView = ({ deletedAt, undoToken, priorFood, ...row }) => ({
  ...row, userName: lookup(people, row.userId, 'Person').name,
});

function stats(userId) {
  const rows = orders.filter((row) => row.userId === userId && received(row));
  return {
    total: uniqueDays(rows),
    thisMonth: uniqueDays(rows.filter((row) => row.orderDate.startsWith(month))),
    lastMonth: uniqueDays(rows.filter((row) => row.orderDate.startsWith(previous))),
    lastFoodDate: rows.sort(byDate)[0]?.orderDate ?? null,
  };
}
const personView = (person) => ({ ...person, ...stats(person.id) });

function page(items, { limit = 30, offset = 0 }) {
  return { items: items.slice(offset, offset + limit), hasMore: items.length > offset + limit };
}
function listOrders(input) {
  const rows = orders.filter(live).map(orderView).filter((row) =>
    (!input.userId || row.userId === input.userId) &&
    (!input.month || row.orderDate.startsWith(input.month)) &&
    (!input.from || row.orderDate >= input.from) && (!input.to || row.orderDate <= input.to) &&
    [row.foodName, row.notes, row.userName].some((value) => search(value, input.q)));
  return page(rows.sort(byDate), input);
}
const invite = (id) => 'https://t.me/FoodTrackerDemoBot?start=DEMO' +
  id.toString(32).toUpperCase().padStart(4, '2') + (++undoSequence).toString(32).toUpperCase().padStart(4, '2');

function remove(rows) {
  const undoToken = 'demo-' + ++undoSequence;
  for (const row of rows) Object.assign(row, { deletedAt: new Date().toISOString(), undoToken, priorFood: null });
  return { undoId: rows[0].id, undoToken };
}
function saveOrder(input) {
  const user = lookup(people, input.userId, 'Person');
  const row = input.orderId ? lookup(orders.filter(live), input.orderId, 'Record') : null;
  if ((!row || row.userId !== user.id) && user.status !== 'ACTIVE') fail('INACTIVE', 'Activate this person first.');
  if (!input.force && (!row || row.userId !== input.userId || row.orderDate !== input.orderDate) &&
      orders.some((order) => live(order) && order.userId === user.id && order.orderDate === input.orderDate)) {
    fail('DUPLICATE', 'This person already has a record on that day.');
  }
  const food = foods.find((item) => item.name === input.foodName);
  const values = {
    userId: user.id, orderDate: input.orderDate, foodName: input.foodName,
    foodEmoji: row?.foodName === input.foodName ? row.foodEmoji : food?.emoji ?? '🍱',
    status: input.status ?? 'RECEIVED', notes: input.notes || null, deletedAt: null,
  };
  if (row) return orderView(Object.assign(row, values));
  const created = { id: orders.length + 1, ...values };
  orders.push(created);
  return orderView(created);
}

function dashboard(selectedMonth) {
  const served = orders.filter(received);
  const days = new Set(served.map((row) => row.userId + '/' + row.orderDate));
  const topEaters = people.map(({ id, name }) => ({
    id, name, total: uniqueDays(served.filter((row) => row.userId === id && row.orderDate.startsWith(selectedMonth))),
  })).filter((row) => row.total > 0).sort((a, b) => b.total - a.total || byName(a, b)).slice(0, 10);
  const { from, to } = monthRange(selectedMonth);
  const perDay = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) {
    perDay.push({ date, count: new Set(served.filter((row) => row.orderDate === date).map((row) => row.userId)).size });
  }
  return {
    month: selectedMonth, people: people.length, records: orders.filter(live).length, foodDays: days.size,
    todayCount: [...days].filter((day) => day.endsWith('/' + today)).length,
    monthCount: perDay.reduce((total, day) => total + day.count, 0), topEaters, perDay,
  };
}

function downloadCsv(input) {
  const rows = orders.filter(live).map(orderView).filter((row) =>
    (!input.from || row.orderDate >= input.from) && (!input.to || row.orderDate <= input.to)).sort(byDate);
  const quote = (value) => '"' + String(value ?? '').replace(/^(\s*[=+\-@]|[\t\r\n])/, "'$&").replaceAll('"', '""') + '"';
  const lines = rows.map((row) => [row.userName, row.orderDate, row.foodName, row.status, row.notes].map(quote).join(','));
  const blob = new Blob([['name,date,food,status,notes', ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'food-' + today + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { sent: true, records: rows.length, downloaded: true };
}

const endpoints = {
  me: () => ({ state, name: state === 'ADMIN' ? 'Sam' : state === 'NOT_REGISTERED' ? undefined : viewer.name,
    ...(state === 'USER' ? { stats: stats(viewer.id) } : {}) }),
  myStats: () => stats(viewer.id),
  myOrders: (input) => listOrders({ ...input, userId: viewer.id }),
  adminTodayBoard(input) {
    const date = input.date ?? today;
    const active = people.filter((person) => person.status === 'ACTIVE').sort(byName);
    const rows = active.map((person) => {
      const personStats = stats(person.id);
      const order = orders.filter((row) => received(row) && row.userId === person.id && row.orderDate === date).sort(byDate)[0];
      return { ...person, ...personStats, marked: Boolean(order), lastReceivedDate: personStats.lastFoodDate,
        foodName: order?.foodName, foodEmoji: order?.foodEmoji };
    });
    return { date, ...page(rows.filter((person) => search(person.name, input.q)), input),
      total: rows.length, markedCount: rows.filter((person) => person.marked).length };
  },
  adminToggleDay(input) {
    const person = lookup(people, input.userId, 'Person');
    if (person.status !== 'ACTIVE') fail('INACTIVE', 'Activate this person first.');
    const orderDate = input.date ?? today;
    const rows = orders.filter((row) => received(row) && row.userId === person.id && row.orderDate === orderDate);
    const marked = input.marked ?? (input.force || rows.length === 0);
    if (!marked) return { marked, ...(rows.length ? remove(rows) : {}) };
    if (rows.length && !input.force) return { marked };
    const foodName = input.foodName ?? 'Lunch';
    const skipped = orders.filter((row) => live(row) && row.status === 'SKIPPED' && row.userId === person.id &&
      row.orderDate === orderDate).sort(byDate)[0];
    if (skipped && !input.force) {
      const undoToken = 'demo-' + ++undoSequence;
      const foodEmoji = foods.find((item) => item.name === foodName && item.isActive)?.emoji ?? '🍱';
      const priorFood = { foodName: skipped.foodName, foodEmoji: skipped.foodEmoji };
      Object.assign(skipped, { status: 'RECEIVED', foodName, foodEmoji, undoToken, priorFood });
      return { marked, order: orderView(skipped), undoId: skipped.id, undoToken };
    }
    const order = saveOrder({ ...input, orderDate, foodName, status: 'RECEIVED' });
    return { marked, order };
  },
  adminUndo({ orderId, undoToken }) {
    const row = lookup(orders, orderId, 'Record');
    if (undoToken && undoToken !== row.undoToken) fail('NOT_FOUND', 'That undo has expired.');
    if (row.priorFood) {
      Object.assign(row, row.priorFood, { status: 'SKIPPED', undoToken: null, priorFood: null });
      return { restored: true };
    }
    if (!live(row)) {
      for (const order of orders.filter((item) => item.undoToken === row.undoToken)) {
        Object.assign(order, { deletedAt: null, undoToken: null });
      }
    }
    return { restored: true };
  },
  adminDashboard: ({ month: selected = month }) => dashboard(selected),
  adminListUsers: (input) => page(people.filter((person) => (!input.status || person.status === input.status) &&
    [person.name, person.note].some((value) => search(value, input.q))).sort(byName).map(personView), input),
  adminCreateUser({ name, note }) {
    const id = people.length + 1;
    const inviteLink = invite(id);
    const user = { id, name: name.trim(), note: note?.trim() || null, status: 'ACTIVE', linked: false, inviteLink };
    people.push(user);
    return { user: personView(user), inviteLink };
  },
  adminUpdateUser({ userId, ...changes }) {
    return personView(Object.assign(lookup(people, userId, 'Person'), changes));
  },
  adminRegenInvite({ userId }) {
    const user = lookup(people, userId, 'Person');
    if (user.linked) fail('BAD_INPUT', 'This person has already linked Telegram.');
    user.inviteLink = invite(userId);
    return { inviteLink: user.inviteLink };
  },
  adminUserDetail(input) {
    return { user: personView(lookup(people, input.userId, 'Person')), stats: stats(input.userId), ...listOrders(input) };
  },
  adminListOrders: listOrders,
  adminSaveOrder: saveOrder,
  adminDeleteOrder: ({ orderId }) => remove([lookup(orders.filter(live), orderId, 'Record')]),
  adminFoods: (input) => page([...foods].sort((a, b) => a.sortOrder - b.sortOrder || byName(a, b)), input),
  adminSaveFood({ foodId, ...changes }) {
    if (foods.some((food) => food.name.toLowerCase() === changes.name?.toLowerCase() && food.id !== foodId)) {
      fail('DUPLICATE', 'That food is already on the menu.');
    }
    if (foodId) return Object.assign(lookup(foods, foodId, 'Food'), changes);
    const row = { id: foods.length + 1, emoji: '🍱', isActive: true, sortOrder: 0, ...changes };
    foods.push(row);
    return row;
  },
  adminExport: downloadCsv,
};

export async function call(name, input = {}) {
  await new Promise((resolve) => setTimeout(resolve, 110));
  if (name.startsWith('admin') && state !== 'ADMIN') fail('FORBIDDEN', 'Admins only 🔒');
  if (name === 'myStats' || name === 'myOrders') {
    if (state === 'INACTIVE') fail('INACTIVE', 'This account is paused.');
    if (state !== 'USER') fail('NOT_REGISTERED', 'You need an invite first.');
  }
  if (!Object.hasOwn(endpoints, name)) fail('NOT_FOUND', 'That action is unavailable.');
  return structuredClone(endpoints[name](input));
}
