import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { listFoods } from '../lib/foods.js';
import { pagination } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  return await listFoods(readInput(input, pagination));
}
