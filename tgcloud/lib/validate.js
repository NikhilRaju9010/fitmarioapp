import { MAX_PAGE, PAGE_SIZE } from './config.js';
import { isDate, isMonth } from './dates.js';

export class ValidationError extends Error {}

export function parseInput(input, schema) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Expected an input object.');
  }
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(schema, key)) throw new ValidationError('Unexpected field.');
  }
  return Object.fromEntries(Object.entries(schema).map(([key, validate]) => {
    try {
      return [key, validate(input[key])];
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      throw new ValidationError(`${key}: ${error.message}`);
    }
  }));
}

export const optional = (validate, fallback) => (value) =>
  value === undefined ? fallback : validate(value);

export const integer = (minimum, maximum) => (value) => {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new ValidationError(`Enter a whole number from ${minimum} to ${maximum}.`);
  }
  return value;
};

export const id = integer(1, Number.MAX_SAFE_INTEGER);

export const text = (max) => (value) => {
  if (typeof value !== 'string' || value.length > max || !value.trim() || value.includes('\0')) {
    throw new ValidationError(`Enter text up to ${max} characters.`);
  }
  return value.trim();
};

export const note = (max) => (value) => {
  if (value === null || (typeof value === 'string' && value.length <= max && !value.trim())) return null;
  return text(max)(value);
};

export function boolean(value) {
  if (typeof value !== 'boolean') throw new ValidationError('Expected true or false.');
  return value;
}

export function date(value) {
  if (!isDate(value)) throw new ValidationError('Choose a valid date.');
  return value;
}

export function month(value) {
  if (!isMonth(value)) throw new ValidationError('Choose a valid month.');
  return value;
}

export const oneOf = (...choices) => (value) => {
  if (!choices.includes(value)) throw new ValidationError(`Choose ${choices.join(' or ')}.`);
  return value;
};

export const pagination = {
  limit: optional(integer(1, MAX_PAGE), PAGE_SIZE),
  offset: optional(integer(0, 1_000_000_000), 0),
};
