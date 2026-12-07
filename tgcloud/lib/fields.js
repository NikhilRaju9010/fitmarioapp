import { boolean, date, id, note, oneOf, optional, pagination, text } from './validate.js';

export const name = text(60);
export const notes = note(500);
export const emoji = text(15);
export const q = optional(note(100));
export const userStatus = oneOf('ACTIVE', 'INACTIVE');
export const orderStatus = oneOf('RECEIVED', 'SKIPPED');
export const force = optional(boolean, false);
export const dateRange = { from: optional(date), to: optional(date) };
export const orderFilters = { ...dateRange, userId: optional(id), q, ...pagination };
