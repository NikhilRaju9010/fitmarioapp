import { requireAdmin } from '../lib/auth.js';
import { monthRange } from '../lib/dates.js';
import { readInput } from '../lib/errors.js';
import { listOrders } from '../lib/orders.js';
import { getPerson } from '../lib/people.js';
import { userStats } from '../lib/stats.js';
import { id, month, optional, pagination } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const { userId, month: selectedMonth, ...paging } = readInput(input, {
    userId: id, month: optional(month), ...pagination,
  });
  const user = await getPerson(userId);
  const [stats, history] = await Promise.all([
    userStats(userId),
    listOrders({ userId, ...(selectedMonth ? monthRange(selectedMonth) : {}), ...paging }),
  ]);
  return { user, stats, ...history };
}
