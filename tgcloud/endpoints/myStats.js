import { requireActiveUser } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { userStats } from '../lib/stats.js';

export default async function (input, ctx) {
  const user = await requireActiveUser(ctx);
  readInput(input);
  return await userStats(user.id);
}
