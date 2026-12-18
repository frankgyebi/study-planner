'use strict';
const router = require('express').Router();
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const v = require('../validators');
const c = require('../controllers/planner.controller');

router.use(requireAuth); // every planner route is private

// Subjects
router.get('/subjects', c.subjects.list);
router.post('/subjects', validate({ body: v.subjectSchemas.create }), c.subjects.create);
router.patch('/subjects/:id', validate({ params: v.subjectSchemas.idParam, body: v.subjectSchemas.update }), c.subjects.update);
router.delete('/subjects/:id', validate({ params: v.subjectSchemas.idParam }), c.subjects.remove);

// Tasks & assignments
router.get('/tasks', validate({ query: v.taskSchemas.list }), c.tasks.list);
router.post('/tasks', validate({ body: v.taskSchemas.create }), c.tasks.create);
router.patch('/tasks/:id', validate({ params: v.taskSchemas.idParam, body: v.taskSchemas.update }), c.tasks.update);
router.post('/tasks/:id/cycle', validate({ params: v.taskSchemas.idParam }), c.tasks.cycle);
router.delete('/tasks/:id', validate({ params: v.taskSchemas.idParam }), c.tasks.remove);

// Weekly timetable
router.get('/timetable', c.timetable.list);
router.post('/timetable', validate({ body: v.slotSchemas.create }), c.timetable.create);
router.patch('/timetable/:id', validate({ params: v.slotSchemas.idParam, body: v.slotSchemas.update }), c.timetable.update);
router.delete('/timetable/:id', validate({ params: v.slotSchemas.idParam }), c.timetable.remove);

// Completed lessons / study log
router.get('/lessons', validate({ query: v.lessonSchemas.list }), c.lessons.list);
router.post('/lessons', validate({ body: v.lessonSchemas.create }), c.lessons.create);
router.delete('/lessons/:id', validate({ params: v.lessonSchemas.idParam }), c.lessons.remove);

// Daily goals
router.get('/goals', validate({ query: v.goalSchemas.query }), c.goals.get);
router.put('/goals', validate({ body: v.goalSchemas.upsert }), c.goals.upsert);

// Reminders
router.get('/reminders', c.reminders.list);
router.get('/reminders/due', c.reminders.due);
router.post('/reminders', validate({ body: v.reminderSchemas.create }), c.reminders.create);
router.post('/reminders/:id/ack', validate({ params: v.reminderSchemas.idParam }), c.reminders.acknowledge);
router.delete('/reminders/:id', validate({ params: v.reminderSchemas.idParam }), c.reminders.remove);

// Progress
router.get('/stats/overview', validate({ query: v.statsSchemas.overview }), c.stats.overview);

module.exports = router;
