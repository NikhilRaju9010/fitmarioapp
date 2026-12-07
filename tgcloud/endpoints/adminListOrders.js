import { requireAdmin } from '../lib/auth.js';
import { readInput, requireDateRange } from '../lib/errors.js';
import { orderFilters } from '../lib/fields.js';
import { listOrders } from '../lib/orders.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const filters = readInput(input, orderFilters);
  requireDateRange(filters.from, filters.to);
  return await listOrders(filters);
}
