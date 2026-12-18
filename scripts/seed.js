'use strict';
/** Demo account: demo@studybook.test / demo12345 */
const { connectDatabase, disconnectDatabase } = require('../config/db');
const User = require('../models/User');
const Subject = require('../models/Subject');
const Task = require('../models/Task');
const TimetableSlot = require('../models/TimetableSlot');
const Lesson = require('../models/Lesson');
const Goal = require('../models/Goal');
const Reminder = require('../models/Reminder');
const { dayKey, addDays } = require('../utils/dates');

const EMAIL = 'demo@studybook.test';
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

(async () => {
  await connectDatabase();
  let user = await User.findOne({ email: EMAIL });
  if (!user) {
    user = await User.create({
      name: 'Ama Mensah', email: EMAIL, institution: 'University of Ghana',
      passwordHash: await User.hashPassword('demo12345'),
    });
  }
  const uid = user._id;
  await Promise.all([Subject, Task, TimetableSlot, Lesson, Goal, Reminder].map((M) => M.deleteMany({ user: uid })));

  const subjects = await Subject.insertMany([
    { user: uid, name: 'Data Structures', code: 'CS201', teacher: 'Dr. Owusu', colour: '#4f46e5', weeklyTargetMinutes: 300 },
    { user: uid, name: 'Linear Algebra', code: 'MATH210', teacher: 'Prof. Antwi', colour: '#0891b2', weeklyTargetMinutes: 240 },
    { user: uid, name: 'Organic Chemistry', code: 'CHEM205', teacher: 'Dr. Baidoo', colour: '#15803d', weeklyTargetMinutes: 180 },
    { user: uid, name: 'Technical Writing', code: 'ENG150', teacher: 'Ms. Adjei', colour: '#b45309', weeklyTargetMinutes: 120 },
  ]);
  const [cs, math, chem, eng] = subjects;

  const soon = (days, hour = 17) => { const d = addDays(new Date(), days); d.setHours(hour, 0, 0, 0); return d; };
  await Task.insertMany([
    { user: uid, subject: cs._id, title: 'Implement a balanced BST', kind: 'assignment', priority: 'high', dueDate: soon(2), estimatedMinutes: 180, details: 'Insertion, deletion and rotation tests.' },
    { user: uid, subject: math._id, title: 'Problem set 6: eigenvalues', kind: 'assignment', priority: 'medium', dueDate: soon(4), estimatedMinutes: 120 },
    { user: uid, subject: chem._id, title: 'Lab report: esterification', kind: 'assignment', priority: 'high', dueDate: soon(-1), estimatedMinutes: 90 },
    { user: uid, subject: cs._id, title: 'Revise graph traversal', kind: 'revision', priority: 'medium', dueDate: soon(6), estimatedMinutes: 60, status: 'doing' },
    { user: uid, subject: eng._id, title: 'Draft the report introduction', kind: 'task', priority: 'low', dueDate: soon(9), estimatedMinutes: 45 },
    { user: uid, subject: math._id, title: 'Mid-semester exam', kind: 'exam', priority: 'high', dueDate: soon(14, 9), estimatedMinutes: 0 },
    { user: uid, subject: chem._id, title: 'Read chapter 7', kind: 'task', priority: 'low', status: 'done', completedAt: new Date(), estimatedMinutes: 40 },
  ]);

  await TimetableSlot.insertMany([
    { user: uid, subject: cs._id, day: 0, start: '08:00', end: '10:00', kind: 'class', location: 'JQB 21' },
    { user: uid, subject: math._id, day: 0, start: '14:00', end: '15:30', kind: 'class', location: 'Math Block A' },
    { user: uid, subject: chem._id, day: 1, start: '10:00', end: '13:00', kind: 'lab', location: 'Chem Lab 2' },
    { user: uid, subject: cs._id, day: 2, start: '16:00', end: '18:00', kind: 'study', location: 'Library' },
    { user: uid, subject: eng._id, day: 3, start: '09:00', end: '10:30', kind: 'tutorial', location: 'LT 3' },
    { user: uid, subject: math._id, day: 4, start: '15:00', end: '17:00', kind: 'study', location: 'Library' },
    { user: uid, subject: chem._id, day: 5, start: '10:00', end: '12:00', kind: 'study', location: 'Home' },
  ]);

  const topics = {
    [cs._id]: ['Linked lists', 'Hash tables', 'Binary search trees', 'Graph traversal', 'Big-O analysis'],
    [math._id]: ['Row reduction', 'Determinants', 'Eigenvalues', 'Vector spaces'],
    [chem._id]: ['Alkene reactions', 'Stereochemistry', 'Esterification', 'NMR basics'],
    [eng._id]: ['Report structure', 'Citations', 'Editing drafts'],
  };
  const lessons = [];
  for (let back = 27; back >= 0; back -= 1) {
    if (Math.random() < 0.25) continue; // rest days
    const date = addDays(new Date(), -back);
    const sessions = rand(1, 2);
    for (let i = 0; i < sessions; i += 1) {
      const subject = pick(subjects);
      lessons.push({
        user: uid, subject: subject._id, topic: pick(topics[subject._id]),
        date, minutes: rand(25, 110), confidence: rand(2, 5),
      });
    }
  }
  await Lesson.insertMany(lessons);

  await Goal.insertMany([
    { user: uid, day: dayKey(), targetMinutes: 150, note: 'Finish the BST assignment' },
    { user: uid, day: dayKey(addDays(new Date(), -1)), targetMinutes: 120 },
  ]);

  await Reminder.insertMany([
    { user: uid, message: 'Submit the chemistry lab report', remindAt: new Date(Date.now() - 3600000) },
    { user: uid, message: 'Group study session at the library', remindAt: new Date(Date.now() + 86400000) },
  ]);

  console.log(`[seed] ${subjects.length} subjects, 7 tasks, 7 timetable blocks, ${lessons.length} lessons`);
  console.log(`[seed] sign in with ${EMAIL} / demo12345`);
  await disconnectDatabase();
  process.exit(0);
})().catch((e) => { console.error('[seed] failed:', e); process.exit(1); });
