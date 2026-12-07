import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { dashboard } from '../lib/stats.js';
import { month, optional } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const { month: selectedMonth } = readInput(input, { month: optional(month) });
  return await dashboard(selectedMonth);
}
