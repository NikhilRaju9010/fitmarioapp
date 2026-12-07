import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { undoOrder } from '../lib/orders.js';
import { id, optional, text } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const { orderId, undoToken } = readInput(input, { orderId: id, undoToken: optional(text(64)) });
  return await undoOrder(orderId, undoToken);
}
