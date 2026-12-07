import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { name, notes, userStatus } from '../lib/fields.js';
import { updatePerson } from '../lib/people.js';
import { id, optional } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const person = readInput(input, { userId: id, name: optional(name), note: optional(notes), status: optional(userStatus) });
  return await updatePerson(person);
}
