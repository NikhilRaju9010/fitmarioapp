import { requireAdmin, telegramUser } from '../lib/auth.js';
import { sendExport } from '../lib/csv.js';
import { readInput, requireDateRange } from '../lib/errors.js';
import { dateRange } from '../lib/fields.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const filters = readInput(input, dateRange);
  requireDateRange(filters.from, filters.to);
  return await sendExport(telegramUser(ctx).id, filters);
}
