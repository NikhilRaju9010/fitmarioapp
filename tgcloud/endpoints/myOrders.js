import { requireActiveUser } from '../lib/auth.js';
import { monthRange } from '../lib/dates.js';
import { readInput } from '../lib/errors.js';
import { listOrders } from '../lib/orders.js';
import { month, optional, pagination } from '../lib/validate.js';

export default async function (input, ctx) {
  const user = await requireActiveUser(ctx);
  const { month: selectedMonth, ...paging } = readInput(input, { month: optional(month), ...pagination });
  return await listOrders({ userId: user.id, ...(selectedMonth ? monthRange(selectedMonth) : {}), ...paging });
}
