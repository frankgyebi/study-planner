const SESSION_KEY = 'studybook-guest-session';
const DATA_KEY = 'studybook-guest-data';

const localDay = (date = new Date()) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const monday = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};
const makeId = () => globalThis.crypto?.randomUUID?.() || `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const subjectRef = (record, data) => {
  const subject = data.subjects.find((item) => item.id === record.subject);
  return { ...record, subject: subject ? { id: subject.id, name: subject.name, colour: subject.colour } : null };
};

function freshData() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return {
    subjects: [{ id: 'guest-subject', name: 'Study Skills', code: '', teacher: '', colour: '#4f46e5', weeklyTargetMinutes: 180, archived: false }],
    tasks: [
      { id: 'guest-task-1', title: 'Review this week’s notes', details: 'A sample task you can edit or remove.', subject: 'guest-subject', kind: 'revision', status: 'todo', priority: 'medium', dueDate: tomorrow.toISOString(), estimatedMinutes: 45, createdAt: now.toISOString() },
      { id: 'guest-task-2', title: 'Plan a study session', details: '', subject: 'guest-subject', kind: 'task', status: 'doing', priority: 'low', dueDate: null, estimatedMinutes: 30, createdAt: now.toISOString() },
    ],
    slots: [],
    lessons: [{ id: 'guest-lesson-1', subject: 'guest-subject', topic: 'Getting started', minutes: 30, date: yesterday.toISOString(), confidence: 4, notes: 'Sample entry — add your own study log.' }],
    goals: {},
    reminders: [],
  };
}

function readData() {
  try {
    const saved = localStorage.getItem(DATA_KEY);
    if (!saved) {
      const initial = freshData();
      save(initial);
      return initial;
    }
    const parsed = JSON.parse(saved);
    if (['subjects', 'tasks', 'slots', 'lessons', 'reminders'].every((key) => Array.isArray(parsed[key])) &&
        parsed.goals && typeof parsed.goals === 'object') return parsed;
    throw new Error('Stored guest planner data is invalid.');
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Guest planner data could not be read from this browser.');
    throw error;
  }
}

function save(data) {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
}

function mutate(change) {
  const data = readData();
  const result = change(data);
  save(data);
  return result;
}

const isGuestSession = () => localStorage.getItem(SESSION_KEY) === 'true';
const startGuestSession = () => localStorage.setItem(SESSION_KEY, 'true');
const endGuestSession = () => localStorage.removeItem(SESSION_KEY);

function getGoal(day) {
  const data = readData();
  const key = day || localDay();
  const goal = data.goals[key] || {};
  const achievedMinutes = data.lessons
    .filter((lesson) => localDay(lesson.date) === key)
    .reduce((sum, lesson) => sum + Number(lesson.minutes || 0), 0);
  const targetMinutes = Number(goal.targetMinutes || 0);
  return {
    day: key, targetMinutes, note: goal.note || '', achievedMinutes,
    percent: targetMinutes ? Math.round((achievedMinutes / targetMinutes) * 100) : 0,
    met: targetMinutes > 0 && achievedMinutes >= targetMinutes,
  };
}

function getOverview(weeks = 4) {
  const data = readData();
  const start = monday();
  const historyStart = new Date(start);
  historyStart.setDate(historyStart.getDate() - 7 * (weeks - 1));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const series = [];
  for (const cursor = new Date(historyStart); cursor < end; cursor.setDate(cursor.getDate() + 1)) {
    const day = localDay(cursor);
    series.push({
      day,
      minutes: data.lessons.filter((lesson) => localDay(lesson.date) === day)
        .reduce((sum, lesson) => sum + Number(lesson.minutes || 0), 0),
    });
  }

  const bySubject = data.subjects.map((subject) => {
    const lessons = data.lessons.filter((lesson) => lesson.subject === subject.id && new Date(lesson.date) >= start && new Date(lesson.date) < end);
    const minutes = lessons.reduce((sum, lesson) => sum + Number(lesson.minutes || 0), 0);
    return {
      subjectId: subject.id, name: subject.name, colour: subject.colour, minutes,
      sessions: lessons.length, targetMinutes: subject.weeklyTargetMinutes || 0,
      percent: subject.weeklyTargetMinutes ? Math.round(minutes / subject.weeklyTargetMinutes * 100) : null,
    };
  }).filter((subject) => subject.sessions);

  const counts = { todo: 0, doing: 0, done: 0 };
  data.tasks.forEach((task) => { counts[task.status] = (counts[task.status] || 0) + 1; });
  const today = localDay();
  const weekStart = localDay(start);
  const weekEnd = localDay(end);
  const active = data.tasks.filter((task) => task.status !== 'done' && task.dueDate);
  const overdue = active.filter((task) => localDay(task.dueDate) < today).length;
  const dueThisWeek = active.filter((task) => localDay(task.dueDate) >= weekStart && localDay(task.dueDate) < weekEnd).length;
  const lessonDays = new Set(data.lessons.map((lesson) => localDay(lesson.date)));
  let streak = 0;
  const cursor = new Date();
  if (!lessonDays.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (lessonDays.has(localDay(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  const total = counts.todo + counts.doing + counts.done;

  return {
    week: { start, end },
    weekMinutes: series.filter((item) => item.day >= weekStart && item.day < weekEnd).reduce((sum, item) => sum + item.minutes, 0),
    series, bySubject,
    tasks: { ...counts, total, completionRate: total ? Math.round(counts.done / total * 100) : 0, overdue, dueThisWeek },
    streak,
  };
}

function listTasks(query = {}) {
  const data = readData();
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const tomorrow = new Date(start);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const weekStart = monday(now);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  let items = data.tasks.filter((task) => {
    if (query.status && task.status !== query.status) return false;
    if (query.kind && task.kind !== query.kind) return false;
    if (query.subject && task.subject !== query.subject) return false;
    if (query.q && !`${task.title} ${task.details || ''}`.toLowerCase().includes(query.q.toLowerCase())) return false;
    if (query.due === 'overdue' && (!task.dueDate || new Date(task.dueDate) >= start || task.status === 'done')) return false;
    if (query.due === 'today' && (!task.dueDate || new Date(task.dueDate) < start || new Date(task.dueDate) >= tomorrow)) return false;
    if (query.due === 'week' && (!task.dueDate || new Date(task.dueDate) < weekStart || new Date(task.dueDate) >= weekEnd)) return false;
    if (query.due === 'upcoming' && (!task.dueDate || new Date(task.dueDate) < start || task.status === 'done')) return false;
    return true;
  });
  const priority = { high: 0, medium: 1, low: 2 };
  if (query.sort === 'priority') items.sort((a, b) => priority[a.priority] - priority[b.priority]);
  else if (query.sort === '-createdAt') items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  else if (query.sort === 'createdAt') items.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  else if (query.sort === '-dueDate') items.sort((a, b) => new Date(b.dueDate || 0) - new Date(a.dueDate || 0));
  else items.sort((a, b) => (!a.dueDate) - (!b.dueDate) || new Date(a.dueDate || 0) - new Date(b.dueDate || 0));
  if (query.limit) items = items.slice(0, Number(query.limit));
  const counts = items.reduce((result, task) => { result[task.status] += 1; return result; }, { todo: 0, doing: 0, done: 0 });
  return { items: items.map((task) => subjectRef(task, data)), counts, total: items.length };
}

const guestApi = {
  async register() { throw new Error('Create an account after leaving guest mode.'); },
  async login() { throw new Error('Sign in after leaving guest mode.'); },
  async me() { return { user: { id: 'guest', name: 'Guest', email: 'guest@local' } }; },
  async logout() { endGuestSession(); return null; },

  async subjects() { return { subjects: readData().subjects }; },
  async createSubject(body) {
    return mutate((data) => {
      const subject = { ...body, id: makeId(), archived: false };
      data.subjects.push(subject);
      return { subject };
    });
  },
  async updateSubject(id, body) {
    return mutate((data) => {
      const subject = data.subjects.find((item) => item.id === id);
      if (subject) Object.assign(subject, body);
      return { subject };
    });
  },
  async deleteSubject(id) {
    mutate((data) => {
      data.subjects = data.subjects.filter((item) => item.id !== id);
      data.slots = data.slots.filter((item) => item.subject !== id);
      data.lessons = data.lessons.filter((item) => item.subject !== id);
      data.tasks.forEach((task) => { if (task.subject === id) task.subject = null; });
    });
    return null;
  },

  async tasks(query) { return listTasks(query); },
  async createTask(body) {
    return mutate((data) => {
      const task = { ...body, id: makeId(), status: body.status || 'todo', priority: body.priority || 'medium', createdAt: new Date().toISOString() };
      data.tasks.push(task);
      return subjectRef(task, data);
    });
  },
  async updateTask(id, body) {
    return mutate((data) => {
      const task = data.tasks.find((item) => item.id === id);
      if (task) Object.assign(task, body);
      return task ? subjectRef(task, data) : null;
    });
  },
  async cycleTask(id) {
    return mutate((data) => {
      const task = data.tasks.find((item) => item.id === id);
      if (task) task.status = { todo: 'doing', doing: 'done', done: 'todo' }[task.status];
      return task ? subjectRef(task, data) : null;
    });
  },
  async deleteTask(id) { mutate((data) => { data.tasks = data.tasks.filter((item) => item.id !== id); }); return null; },

  async timetable() {
    const data = readData();
    return { slots: data.slots.map((slot) => subjectRef(slot, data)).sort((a, b) => a.day - b.day || a.start.localeCompare(b.start)) };
  },
  async createSlot(body) {
    return mutate((data) => {
      const clashes = data.slots.find((slot) => slot.day === Number(body.day) && body.start < slot.end && body.end > slot.start);
      if (clashes) throw new Error(`That overlaps ${data.subjects.find((item) => item.id === clashes.subject)?.name || 'another block'} (${clashes.start}–${clashes.end}). Pick another time.`);
      const slot = { ...body, day: Number(body.day), id: makeId() };
      data.slots.push(slot);
      return subjectRef(slot, data);
    });
  },
  async updateSlot(id, body) {
    return mutate((data) => {
      const slot = data.slots.find((item) => item.id === id);
      if (!slot) return null;
      const next = { ...slot, ...body, day: Number(body.day ?? slot.day) };
      const clash = data.slots.find((item) => item.id !== id && item.day === next.day && next.start < item.end && next.end > item.start);
      if (clash) throw new Error(`That overlaps ${data.subjects.find((item) => item.id === clash.subject)?.name || 'another block'} (${clash.start}–${clash.end}). Pick another time.`);
      Object.assign(slot, next);
      return subjectRef(slot, data);
    });
  },
  async deleteSlot(id) { mutate((data) => { data.slots = data.slots.filter((item) => item.id !== id); }); return null; },

  async lessons(query = {}) {
    const data = readData();
    let items = data.lessons.filter((lesson) =>
      (!query.subject || lesson.subject === query.subject) &&
      (!query.from || localDay(lesson.date) >= query.from) &&
      (!query.to || localDay(lesson.date) <= query.to));
    items.sort((a, b) => new Date(b.date) - new Date(a.date));
    if (query.limit) items = items.slice(0, Number(query.limit));
    return { items: items.map((lesson) => subjectRef(lesson, data)), total: items.length, totalMinutes: items.reduce((sum, item) => sum + Number(item.minutes || 0), 0) };
  },
  async createLesson(body) {
    return mutate((data) => {
      const lesson = { ...body, id: makeId(), date: body.date || new Date().toISOString() };
      data.lessons.push(lesson);
      return subjectRef(lesson, data);
    });
  },
  async deleteLesson(id) { mutate((data) => { data.lessons = data.lessons.filter((item) => item.id !== id); }); return null; },

  async goal(day) { return { goal: getGoal(day) }; },
  async saveGoal(body) {
    mutate((data) => { data.goals[body.day] = { targetMinutes: Number(body.targetMinutes), note: body.note || '' }; });
    return getGoal(body.day);
  },

  async reminders() { return { reminders: readData().reminders }; },
  async dueReminders() { return { reminders: readData().reminders.filter((item) => !item.acknowledgedAt && new Date(item.remindAt) <= new Date()) }; },
  async createReminder(body) {
    return mutate((data) => {
      const reminder = { ...body, id: makeId(), acknowledgedAt: null };
      data.reminders.push(reminder);
      return reminder;
    });
  },
  async ackReminder(id) {
    return mutate((data) => {
      const reminder = data.reminders.find((item) => item.id === id);
      if (reminder) reminder.acknowledgedAt = new Date().toISOString();
      return reminder || null;
    });
  },
  async deleteReminder(id) { mutate((data) => { data.reminders = data.reminders.filter((item) => item.id !== id); }); return null; },
  async overview(weeks) { return getOverview(Number(weeks) || 4); },
};

export { endGuestSession, guestApi, isGuestSession, startGuestSession };
