const IST_MS = 19_800_000;
const DAY_MS = 86_400_000;
const datePattern = /^(?!0000)\d{4}-\d{2}-\d{2}$/;
const monthPattern = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/;
const midnight = (date) => new Date(`${date}T00:00:00Z`);
const isoDay = (date) => date.toISOString().slice(0, 10);

export function todayIST(now = Date.now()) {
  return isoDay(new Date(Number(now) + IST_MS));
}

export function monthIST(now = Date.now()) {
  return todayIST(now).slice(0, 7);
}

export function isDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const date = midnight(value);
  return !Number.isNaN(date.getTime()) && isoDay(date) === value;
}

export function isMonth(value) {
  return typeof value === 'string' && monthPattern.test(value);
}

export function shiftDate(date, byDays) {
  return isoDay(new Date(midnight(date).getTime() + byDays * DAY_MS));
}

export function prevMonth(month) {
  const date = midnight(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return isoDay(date).slice(0, 7);
}

export function monthRange(month) {
  const from = `${month}-01`;
  const date = midnight(from);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return { from, to: isoDay(date) };
}
