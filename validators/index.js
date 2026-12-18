'use strict';
const { z } = require('zod');

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected format YYYY-MM-DD');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM');
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #4f46e5');

const authSchemas = {
  register: z.object({
    name: z.string().trim().min(2, 'Name is too short').max(80),
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    password: z.string().min(8, 'Use at least 8 characters').max(128),
    institution: z.string().trim().max(120).optional(),
  }),
  login: z.object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    password: z.string().min(1, 'Password is required'),
  }),
};

const subjectSchemas = {
  create: z.object({
    name: z.string().trim().min(1, 'Give the subject a name').max(60),
    code: z.string().trim().max(16).optional().default(''),
    teacher: z.string().trim().max(80).optional().default(''),
    colour: colour.optional().default('#4f46e5'),
    weeklyTargetMinutes: z.coerce.number().int().min(0).max(10080).optional().default(180),
  }),
  update: z.object({
    name: z.string().trim().min(1).max(60).optional(),
    code: z.string().trim().max(16).optional(),
    teacher: z.string().trim().max(80).optional(),
    colour: colour.optional(),
    weeklyTargetMinutes: z.coerce.number().int().min(0).max(10080).optional(),
    archived: z.coerce.boolean().optional(),
  }).refine((o) => Object.keys(o).length, { message: 'Nothing to update' }),
  idParam: z.object({ id: objectId }),
};

const taskSchemas = {
  create: z.object({
    title: z.string().trim().min(1, 'Give the task a title').max(140),
    details: z.string().trim().max(1000).optional().default(''),
    subject: objectId.nullable().optional(),
    kind: z.enum(['task', 'assignment', 'revision', 'exam']).optional().default('task'),
    status: z.enum(['todo', 'doing', 'done']).optional().default('todo'),
    priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
    dueDate: z.coerce.date().nullable().optional(),
    estimatedMinutes: z.coerce.number().int().min(0).max(100000).optional().default(60),
  }),
  update: z.object({
    title: z.string().trim().min(1).max(140).optional(),
    details: z.string().trim().max(1000).optional(),
    subject: objectId.nullable().optional(),
    kind: z.enum(['task', 'assignment', 'revision', 'exam']).optional(),
    status: z.enum(['todo', 'doing', 'done']).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    dueDate: z.coerce.date().nullable().optional(),
    estimatedMinutes: z.coerce.number().int().min(0).max(100000).optional(),
  }).refine((o) => Object.keys(o).length, { message: 'Nothing to update' }),
  list: z.object({
    status: z.enum(['todo', 'doing', 'done']).optional(),
    kind: z.enum(['task', 'assignment', 'revision', 'exam']).optional(),
    subject: objectId.optional(),
    q: z.string().trim().max(80).optional(),
    due: z.enum(['overdue', 'today', 'week', 'upcoming']).optional(),
    sort: z.enum(['dueDate', '-dueDate', 'priority', 'createdAt', '-createdAt']).optional().default('dueDate'),
    limit: z.coerce.number().int().min(1).max(200).optional().default(100),
  }),
  idParam: z.object({ id: objectId }),
};

const slotSchemas = {
  create: z.object({
    subject: objectId,
    day: z.coerce.number().int().min(0).max(6),
    start: time,
    end: time,
    location: z.string().trim().max(80).optional().default(''),
    kind: z.enum(['class', 'study', 'lab', 'tutorial']).optional().default('study'),
  }).refine((o) => o.end > o.start, { message: 'End time must be after the start time', path: ['end'] }),
  update: z.object({
    subject: objectId.optional(),
    day: z.coerce.number().int().min(0).max(6).optional(),
    start: time.optional(),
    end: time.optional(),
    location: z.string().trim().max(80).optional(),
    kind: z.enum(['class', 'study', 'lab', 'tutorial']).optional(),
  }).refine((o) => Object.keys(o).length, { message: 'Nothing to update' }),
  idParam: z.object({ id: objectId }),
};

const lessonSchemas = {
  create: z.object({
    subject: objectId,
    topic: z.string().trim().min(1, 'What did you study?').max(140),
    date: z.coerce.date().optional(),
    minutes: z.coerce.number().int().min(1, 'At least 1 minute').max(1440),
    confidence: z.coerce.number().int().min(1).max(5).optional().default(3),
    notes: z.string().trim().max(1000).optional().default(''),
  }),
  list: z.object({
    subject: objectId.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  }),
  idParam: z.object({ id: objectId }),
};

const goalSchemas = {
  upsert: z.object({
    day: dayString,
    targetMinutes: z.coerce.number().int().min(5, 'Aim for at least 5 minutes').max(1440),
    note: z.string().trim().max(140).optional().default(''),
  }),
  query: z.object({ day: dayString.optional() }),
};

const reminderSchemas = {
  create: z.object({
    message: z.string().trim().min(1, 'What is the reminder about?').max(160),
    remindAt: z.coerce.date(),
    task: objectId.nullable().optional(),
  }),
  idParam: z.object({ id: objectId }),
};

const statsSchemas = {
  overview: z.object({ weeks: z.coerce.number().int().min(1).max(12).optional().default(4) }),
};

module.exports = {
  authSchemas, subjectSchemas, taskSchemas, slotSchemas,
  lessonSchemas, goalSchemas, reminderSchemas, statsSchemas, objectId,
};
