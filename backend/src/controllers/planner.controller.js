'use strict';
/** Thin HTTP layer: every handler delegates to a service and shapes the response. */
const asyncHandler = require('../utils/asyncHandler');
const subjects = require('../services/subject.service');
const tasks = require('../services/task.service');
const timetable = require('../services/timetable.service');
const lessons = require('../services/lesson.service');
const goals = require('../services/goal.service');
const reminders = require('../services/reminder.service');
const stats = require('../services/stats.service');

exports.subjects = {
  list: asyncHandler(async (req, res) => res.json({ subjects: (await subjects.list(req.user.id)).map((s) => s.toJSON()) })),
  create: asyncHandler(async (req, res) => res.status(201).json({ subject: (await subjects.create(req.user.id, req.body)).toJSON() })),
  update: asyncHandler(async (req, res) => res.json({ subject: (await subjects.update(req.user.id, req.params.id, req.body)).toJSON() })),
  remove: asyncHandler(async (req, res) => { await subjects.remove(req.user.id, req.params.id); res.status(204).send(); }),
};

exports.tasks = {
  list: asyncHandler(async (req, res) => res.json(await tasks.list(req.user.id, req.query))),
  create: asyncHandler(async (req, res) => res.status(201).json({ task: (await tasks.create(req.user.id, req.body)).toJSON() })),
  update: asyncHandler(async (req, res) => res.json({ task: (await tasks.update(req.user.id, req.params.id, req.body)).toJSON() })),
  cycle: asyncHandler(async (req, res) => res.json({ task: (await tasks.cycleStatus(req.user.id, req.params.id)).toJSON() })),
  remove: asyncHandler(async (req, res) => { await tasks.remove(req.user.id, req.params.id); res.status(204).send(); }),
};

exports.timetable = {
  list: asyncHandler(async (req, res) => res.json({ slots: (await timetable.list(req.user.id)).map((s) => s.toJSON()) })),
  create: asyncHandler(async (req, res) => res.status(201).json({ slot: (await timetable.create(req.user.id, req.body)).toJSON() })),
  update: asyncHandler(async (req, res) => res.json({ slot: (await timetable.update(req.user.id, req.params.id, req.body)).toJSON() })),
  remove: asyncHandler(async (req, res) => { await timetable.remove(req.user.id, req.params.id); res.status(204).send(); }),
};

exports.lessons = {
  list: asyncHandler(async (req, res) => res.json(await lessons.list(req.user.id, req.query))),
  create: asyncHandler(async (req, res) => res.status(201).json({ lesson: (await lessons.create(req.user.id, req.body)).toJSON() })),
  remove: asyncHandler(async (req, res) => { await lessons.remove(req.user.id, req.params.id); res.status(204).send(); }),
};

exports.goals = {
  get: asyncHandler(async (req, res) => res.json({ goal: await goals.forDay(req.user.id, req.query.day) })),
  upsert: asyncHandler(async (req, res) => {
    await goals.upsert(req.user.id, req.body);
    res.status(201).json({ goal: await goals.forDay(req.user.id, req.body.day) });
  }),
};

exports.reminders = {
  list: asyncHandler(async (req, res) => res.json({ reminders: (await reminders.list(req.user.id)).map((r) => r.toJSON()) })),
  due: asyncHandler(async (req, res) => res.json({ reminders: (await reminders.due(req.user.id)).map((r) => r.toJSON()) })),
  create: asyncHandler(async (req, res) => res.status(201).json({ reminder: (await reminders.create(req.user.id, req.body)).toJSON() })),
  acknowledge: asyncHandler(async (req, res) => res.json({ reminder: (await reminders.acknowledge(req.user.id, req.params.id)).toJSON() })),
  remove: asyncHandler(async (req, res) => { await reminders.remove(req.user.id, req.params.id); res.status(204).send(); }),
};

exports.stats = {
  overview: asyncHandler(async (req, res) => res.json(await stats.overview(req.user.id, req.query.weeks))),
};
