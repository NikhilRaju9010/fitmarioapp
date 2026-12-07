import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { q, userStatus } from '../lib/fields.js';
import { listPeople } from '../lib/people.js';
import { optional, pagination } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const options = readInput(input, { q, status: optional(userStatus), ...pagination });
  return await listPeople(options);
}
