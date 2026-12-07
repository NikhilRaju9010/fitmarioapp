import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { emoji, name } from '../lib/fields.js';
import { saveFood } from '../lib/foods.js';
import { boolean, id, integer, optional } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const food = readInput(input, {
    foodId: optional(id), name, emoji: optional(emoji), isActive: optional(boolean),
    sortOrder: optional(integer(0, 9_999)),
  });
  return await saveFood(food);
}
