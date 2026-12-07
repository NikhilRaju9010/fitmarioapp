import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { regenerateInvite } from '../lib/people.js';
import { id } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const { userId } = readInput(input, { userId: id });
  return await regenerateInvite(userId);
}
