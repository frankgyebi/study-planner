export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const COLOURS = ['#4f46e5', '#0891b2', '#15803d', '#b45309', '#c2410c', '#be123c', '#7c3aed', '#0f766e'];

/** 0 = Monday (the timetable's week starts on Monday). */
export const mondayIndex = (date = new Date()) => (date.getDay() + 6) % 7;

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function minutes(total) {
  const t = Math.max(0, Math.round(total || 0));
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export const dateLabel = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Date(iso).toLocaleDateString(undefined, opts);

export function relativeDue(iso) {
  if (!iso) return { text: 'No deadline', tone: 'none' };
  const due = new Date(iso);
  const now = new Date();
  const days = Math.round((new Date(due.getFullYear(), due.getMonth(), due.getDate()) -
    new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  const time = due.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (days < 0) return { text: `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'}`, tone: 'overdue' };
  if (days === 0) return { text: `Due today, ${time}`, tone: 'today' };
  if (days === 1) return { text: `Due tomorrow, ${time}`, tone: 'soon' };
  if (days <= 7) return { text: `Due in ${days} days`, tone: 'soon' };
  return { text: `Due ${due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`, tone: 'later' };
}

/** For <input type="datetime-local"> which needs local time without a timezone suffix. */
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
