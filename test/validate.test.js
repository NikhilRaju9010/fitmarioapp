import assert from 'node:assert/strict';
import test from 'node:test';
import { ValidationError, boolean, date, id, note, pagination, parseInput, text } from '../tgcloud/lib/validate.js';

test('validates IDs and dates, trims text and preserves explicit false', () => {
  assert.deepEqual(parseInput({
    userId: 4, name: '  Priya  ', note: '  ', orderDate: '2026-02-28', marked: false,
  }, { userId: id, name: text(20), note: note(40), orderDate: date, marked: boolean }),
  { userId: 4, name: 'Priya', note: null, orderDate: '2026-02-28', marked: false });
  for (const userId of [0, -1, '2', 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => parseInput({ userId }, { userId: id }), ValidationError);
  }
  assert.throws(() => parseInput({ name: 'x'.repeat(21) }, { name: text(20) }), ValidationError);
  assert.throws(() => parseInput({ orderDate: '2026-02-29' }, { orderDate: date }), ValidationError);
  assert.throws(() => parseInput({ marked: 'false' }, { marked: boolean }), ValidationError);
});

test('pagination defaults to 30 and rejects values above 100 or negative offsets', () => {
  assert.deepEqual(parseInput({}, pagination), { limit: 30, offset: 0 });
  assert.deepEqual(parseInput({ limit: 100, offset: 24 }, pagination), { limit: 100, offset: 24 });
  for (const input of [{ limit: 0 }, { limit: 101 }, { limit: '10' }, { offset: -1 }, { offset: 0.5 }]) {
    assert.throws(() => parseInput(input, pagination), ValidationError);
  }
});
