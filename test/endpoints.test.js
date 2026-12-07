import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { call, documents, endpoints, message, resetTelegram } from './support/local-telegram.js';
import { monthIST, todayIST } from '../tgcloud/lib/dates.js';

const now = todayIST();
beforeEach(resetTelegram);

function join(inviteLink, id) {
  const code = new URL(inviteLink).searchParams.get('start');
  return message({ chat: { type: 'private', id }, from: { id, username: 'demo' }, text: '/start ' + code });
}
const makePerson = (name = 'Priya') => call('adminCreateUser', { name });
const rejectsCode = (promise, code) => assert.rejects(promise, (error) => error.parameters?.code === code);

test('only the configured Telegram ID can call each admin endpoint', async () => {
  const adminEndpoints = Object.keys(endpoints).filter((name) => name.startsWith('admin'));
  assert.equal(adminEndpoints.length, 15);
  for (const name of adminEndpoints) {
    await rejectsCode(call(name, { role: 'ADMIN', userId: 9000 }, 1100), 'FORBIDDEN');
  }
  assert.equal((await call('me')).state, 'ADMIN');
  assert.equal((await call('me')).state, 'ADMIN');
});

test('invite is single-use, claiming is atomic, existing links stay associated', async () => {
  const a = await makePerson('Priya');
  const b = await makePerson('Arjun');
  assert.match(new URL(a.inviteLink).searchParams.get('start'), /^[A-Z2-9]{10,}$/);
  await Promise.all([join(a.inviteLink, 1101), join(a.inviteLink, 1102)]);
  const linked = await Promise.all([call('me', {}, 1101), call('me', {}, 1102)]);
  assert.deepEqual(linked.map((result) => result.state).sort(), ['NOT_REGISTERED', 'USER']);
  const winner = linked[0].state === 'USER' ? 1101 : 1102;
  await join(b.inviteLink, winner);
  assert.equal((await call('me', {}, winner)).name, 'Priya');
  await join(b.inviteLink, 1103);
  assert.equal((await call('me', {}, 1103)).name, 'Arjun');
  await rejectsCode(call('adminRegenInvite', { userId: a.user.id }), 'BAD_INPUT');
});

test('user sees only their own received totals and history and a paused user loses access', async () => {
  const a = await makePerson('Priya');
  const b = await makePerson('Arjun');
  await join(a.inviteLink, 1101);
  await join(b.inviteLink, 1102);
  const entry = { orderDate: now, foodName: 'Idli' };
  await call('adminSaveOrder', { ...entry, userId: a.user.id });
  await call('adminSaveOrder', { ...entry, userId: b.user.id, status: 'SKIPPED' });
  assert.equal((await call('myStats', {}, 1101)).total, 1);
  assert.equal((await call('myStats', {}, 1102)).lastFoodDate, null);
  assert.equal((await call('myOrders', {}, 1102)).items[0].userId, b.user.id);
  // An extraneous target must never switch the active Telegram identity.
  try {
    assert.equal((await call('myOrders', { userId: b.user.id }, 1101)).items[0].userId, a.user.id);
  } catch (error) {
    if (error.parameters?.code !== 'BAD_INPUT') throw error;
  }
  for (const name of ['myStats', 'myOrders']) await rejectsCode(call(name, {}, 1199), 'NOT_REGISTERED');
  await call('adminUpdateUser', { userId: a.user.id, status: 'INACTIVE' });
  for (const name of ['myStats', 'myOrders']) await rejectsCode(call(name, {}, 1101), 'INACTIVE');
  assert.equal((await call('me', {}, 1101)).state, 'INACTIVE');
  assert.equal((await call('adminUserDetail', { userId: a.user.id })).items.length, 1);
});

test('same-day simultaneous adds get one record, forced duplicate counts as one, and Today can undo both', async () => {
  const { user } = await makePerson();
  const input = { userId: user.id, orderDate: now, foodName: 'Lunch' };
  const attempts = await Promise.allSettled([call('adminSaveOrder', input), call('adminSaveOrder', input)]);
  assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(attempts.find((result) => result.status === 'rejected').reason.parameters?.code, 'DUPLICATE');
  await call('adminSaveOrder', { ...input, force: true });
  let report = await call('adminDashboard', { month: monthIST() });
  assert.equal(report.records, 2);
  assert.equal(report.foodDays, 1);
  assert.equal(report.todayCount, 1);
  const unmark = await call('adminToggleDay', { userId: user.id, date: now, marked: false });
  assert.equal(unmark.marked, false);
  assert.ok(unmark.undoId);
  report = await call('adminDashboard', { month: monthIST() });
  assert.equal(report.records, 0);
  await call('adminUndo', { orderId: unmark.undoId, ...(unmark.undoToken ? { undoToken: unmark.undoToken } : {}) });
  report = await call('adminDashboard', { month: monthIST() });
  assert.equal(report.records, 2);
  assert.equal(report.foodDays, 1);
});

test('record validation, paging and soft delete preserve history while food names are snapshots', async () => {
  const { user } = await makePerson();
  for (const invalid of [{ orderDate: '2026-04-31' }, { userId: '2' }, { foodName: 'x'.repeat(1000) }]) {
    await rejectsCode(call('adminSaveOrder', { userId: user.id, orderDate: now, foodName: 'Idli', ...invalid }), 'BAD_INPUT');
  }
  await rejectsCode(call('adminListOrders', { limit: 10_000 }), 'BAD_INPUT');
  const food = await call('adminSaveFood', { name: 'Idli', emoji: '🥣' });
  const original = await call('adminSaveOrder', { userId: user.id, orderDate: now, foodName: food.name });
  await call('adminSaveFood', { foodId: food.id, name: 'Sambar idli', emoji: '🍲' });
  await call('adminSaveOrder', { userId: user.id, orderDate: now, foodName: 'Sambar idli', force: true });
  const page = await call('adminListOrders', { limit: 1 });
  assert.equal(page.items.length, 1);
  assert.equal(page.hasMore, true);
  assert.equal((await call('adminListOrders', { limit: 1, offset: 1 })).items[0].foodName, 'Idli');
  const removed = await call('adminDeleteOrder', { orderId: original.id });
  assert.equal((await call('adminListOrders', {})).items.length, 1);
  await call('adminUndo', { orderId: removed.undoId, ...(removed.undoToken ? { undoToken: removed.undoToken } : {}) });
  assert.equal((await call('adminListOrders', {})).items.length, 2);
});

test('marking a skipped day updates the existing record and undo restores its original snapshot', async () => {
  const { user } = await makePerson();
  const skipped = await call('adminSaveOrder', {
    userId: user.id, orderDate: now, foodName: 'Tea', status: 'SKIPPED', notes: 'Out of office',
  });
  const before = await call('adminTodayBoard', { date: now });
  assert.equal(before.items[0].marked, false);
  const mark = { userId: user.id, date: now, foodName: 'Lunch', marked: true };
  const receipts = await Promise.all([call('adminToggleDay', mark), call('adminToggleDay', mark)]);
  assert.ok(receipts.every((receipt) => receipt.marked));
  const changed = receipts.find((receipt) => receipt.undoId);
  assert.equal(changed.order.id, skipped.id);
  assert.equal(changed.order.notes, 'Out of office');
  assert.equal((await call('adminTodayBoard', { date: now })).items[0].foodName, 'Lunch');
  const { items } = await call('adminListOrders', { userId: user.id });
  assert.equal(items.length, 1);
  await call('adminUndo', { orderId: changed.undoId, undoToken: changed.undoToken });
  const restored = (await call('adminListOrders', { userId: user.id })).items[0];
  assert.equal(restored.foodName, 'Tea');
  assert.equal(restored.status, 'SKIPPED');
});

test('CSV reaches only the admin chat and escapes commas, quotes, formulas and Unicode', async () => {
  const { user } = await makePerson('Priya, Rao');
  await call('adminSaveOrder', { userId: user.id, orderDate: now, foodName: 'Dal 🍲', notes: '=1+2 "warm"' });
  await call('adminExport', { from: now, to: now });
  assert.equal(documents.length, 1);
  assert.equal(documents[0].chat_id, 9000);
  const csv = new TextDecoder().decode(documents[0].document.bytes);
  assert.match(csv, /name,date,food,status,notes/);
  assert.match(csv, /"Priya, Rao"/);
  assert.match(csv, /Dal 🍲/);
  assert.match(csv, /'=1\+2 ""warm""/);
});
