import { requireAdmin } from '../lib/auth.js';
import { DEFAULT_FOOD } from '../lib/config.js';
import { todayIST } from '../lib/dates.js';
import { readInput } from '../lib/errors.js';
import { force, name } from '../lib/fields.js';
import { toggleDay } from '../lib/orders.js';
import { boolean, date, id, optional } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const options = readInput(input, {
    userId: id, date: optional(date, todayIST()), foodName: optional(name, DEFAULT_FOOD),
    force, marked: optional(boolean),
  });
  return await toggleDay(options);
}
