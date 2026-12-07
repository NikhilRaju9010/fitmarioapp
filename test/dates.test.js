import assert from 'node:assert/strict';
import test from 'node:test';
import { isDate, isMonth, monthIST, monthRange, prevMonth, shiftDate, todayIST } from '../tgcloud/lib/dates.js';

test('food dates switch at midnight in Kolkata at the year boundary', () => {
  const before = Date.parse('2026-12-31T18:29:59Z');
  const after = Date.parse('2026-12-31T18:30:01Z');
  assert.equal(todayIST(before), '2026-12-31');
  assert.equal(todayIST(after), '2027-01-01');
  assert.equal(monthIST(after), '2027-01');
  assert.equal(prevMonth('2027-01'), '2026-12');
});

test('date utilities handle actual month lengths and reject impossible dates', () => {
  assert.deepEqual(monthRange('2024-02'), { from: '2024-02-01', to: '2024-02-29' });
  assert.deepEqual(monthRange('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(monthRange('2026-04'), { from: '2026-04-01', to: '2026-04-30' });
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDate('2024-03-01', -1), '2024-02-29');
  assert.equal(isDate('2024-02-29'), true);
  for (const date of ['2026-02-29', '2026-02-31', '2026-04-31', '2026-12-00', '2026-2-01', null]) {
    assert.equal(isDate(date), false, String(date));
  }
  assert.equal(isMonth('2026-12'), true);
  for (const month of ['2026-00', '2026-13', '2026-4', '2026-01-01', 202601]) {
    assert.equal(isMonth(month), false, String(month));
  }
});
