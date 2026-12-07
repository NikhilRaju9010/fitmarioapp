import { requireAdmin } from '../lib/auth.js';
import { readInput } from '../lib/errors.js';
import { name, notes } from '../lib/fields.js';
import { createPerson } from '../lib/people.js';
import { optional } from '../lib/validate.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const person = readInput(input, { name, note: optional(notes, null) });
  return await createPerson(person);
}
