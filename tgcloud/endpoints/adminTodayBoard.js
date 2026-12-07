import { requireAdmin } from '../lib/auth.js';
import { todayIST } from '../lib/dates.js';
import { readInput } from '../lib/errors.js';
import { q } from '../lib/fields.js';
import { todayBoard } from '../lib/people.js';
import { date, optional, pagination } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const options = readInput(input, { date: optional(date, todayIST()), q, ...pagination });
  return await todayBoard(options);
}
