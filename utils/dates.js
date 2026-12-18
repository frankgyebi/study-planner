'use strict';
const pad = (n) => String(n).padStart(2, '0');

const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const endOfDay = (d = new Date()) => { const x = startOfDay(d); x.setDate(x.getDate() + 1); return x; };

/** Monday-based week containing `date`. */
function weekRange(date = new Date()) {
  const start = startOfDay(date);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { start, end };
}

const addDays = (date, n) => { const d = new Date(date); d.setDate(d.getDate() + n); return d; };

/** "HH:MM" -> minutes since midnight. */
const toMinutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

module.exports = { dayKey, startOfDay, endOfDay, weekRange, addDays, toMinutes, pad };
