// Non-leap calendar helpers shared by the UI and scene modules.
export const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const clampMonth = month => Math.max(1, Math.min(12, Math.round(Number(month) || 1)));

export function daysInMonth(month) {
  return MONTH_LENGTHS[clampMonth(month) - 1];
}

export function monthDayToDayOfYear(month, day = 1) {
  const m = clampMonth(month);
  const d = Math.max(1, Math.min(daysInMonth(m), Math.round(Number(day) || 1)));
  let total = 0;
  for (let i = 0; i < m - 1; i++) total += MONTH_LENGTHS[i];
  return total + d;
}

export function dateParts(dayOfYear) {
  let remaining = Math.max(1, Math.min(365, Math.round(Number(dayOfYear) || 1)));
  for (let month = 0; month < 12; month++) {
    if (remaining <= MONTH_LENGTHS[month]) return { month: month + 1, day: remaining };
    remaining -= MONTH_LENGTHS[month];
  }
  return { month: 12, day: 31 };
}
