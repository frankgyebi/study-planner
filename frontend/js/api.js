/** Study Planner API client. The session is an httpOnly cookie — nothing is kept in JS. */
const BASE = '/api';

export class ApiError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details || []; }
  get fieldErrors() { return Object.fromEntries(this.details.map((d) => [d.field, d.message])); }
}

async function request(path, { method = 'GET', body, query } = {}) {
  const url = new URL(BASE + path, location.origin);
  if (query) Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  });

  let res;
  try {
    res = await fetch(url, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new ApiError(0, 'Cannot reach the server. Check your connection.'); }

  if (res.status === 204) return null;
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, payload?.error?.message || 'Request failed', payload?.error?.details);
  return payload;
}

export const api = {
  register: (d) => request('/auth/register', { method: 'POST', body: d }),
  login: (d) => request('/auth/login', { method: 'POST', body: d }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),

  subjects: () => request('/subjects'),
  createSubject: (d) => request('/subjects', { method: 'POST', body: d }),
  updateSubject: (id, d) => request(`/subjects/${id}`, { method: 'PATCH', body: d }),
  deleteSubject: (id) => request(`/subjects/${id}`, { method: 'DELETE' }),

  tasks: (q) => request('/tasks', { query: q }),
  createTask: (d) => request('/tasks', { method: 'POST', body: d }),
  updateTask: (id, d) => request(`/tasks/${id}`, { method: 'PATCH', body: d }),
  cycleTask: (id) => request(`/tasks/${id}/cycle`, { method: 'POST' }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  timetable: () => request('/timetable'),
  createSlot: (d) => request('/timetable', { method: 'POST', body: d }),
  updateSlot: (id, d) => request(`/timetable/${id}`, { method: 'PATCH', body: d }),
  deleteSlot: (id) => request(`/timetable/${id}`, { method: 'DELETE' }),

  lessons: (q) => request('/lessons', { query: q }),
  createLesson: (d) => request('/lessons', { method: 'POST', body: d }),
  deleteLesson: (id) => request(`/lessons/${id}`, { method: 'DELETE' }),

  goal: (day) => request('/goals', { query: { day } }),
  saveGoal: (d) => request('/goals', { method: 'PUT', body: d }),

  reminders: () => request('/reminders'),
  dueReminders: () => request('/reminders/due'),
  createReminder: (d) => request('/reminders', { method: 'POST', body: d }),
  ackReminder: (id) => request(`/reminders/${id}/ack`, { method: 'POST' }),
  deleteReminder: (id) => request(`/reminders/${id}`, { method: 'DELETE' }),

  overview: (weeks) => request('/stats/overview', { query: { weeks } }),
};
