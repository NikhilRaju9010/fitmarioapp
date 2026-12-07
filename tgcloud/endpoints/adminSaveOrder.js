import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { force, name, notes, orderStatus } from '../lib/fields.js';
import { saveOrder } from '../lib/orders.js';
import { date, id, optional } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const order = readInput(input, {
    orderId: optional(id), userId: id, orderDate: date, foodName: name, status: optional(orderStatus),
    notes: optional(notes), force,
  });
  return await saveOrder(order);
}
