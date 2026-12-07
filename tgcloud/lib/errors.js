import { EndpointError } from 'sdk';
import { parseInput, ValidationError } from './validate.js';

export function fail(code, message) {
  throw new EndpointError(message, { code });
}

export function readInput(input, schema = {}) {
  try {
    return parseInput(input, schema);
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    return fail('BAD_INPUT', error.message);
  }
}

export function requireDateRange(from, to) {
  if (from && to && from > to) fail('BAD_INPUT', 'Choose an end date after the start date.');
}

export function duplicate() {
  fail('DUPLICATE', 'This person already has a record for that date.');
}
