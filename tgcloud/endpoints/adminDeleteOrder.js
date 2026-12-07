import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { deleteOrder } from '../lib/orders.js';
import { id } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const { orderId } = readInput(input, { orderId: id });
  return await deleteOrder(orderId);
}
