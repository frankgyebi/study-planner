'use strict';
const mongoose = require('mongoose');
const Lesson = require('../models/Lesson');
const Task = require('../models/Task');
const Subject = require('../models/Subject');
const { weekRange, addDays, dayKey, startOfDay } = require('../utils/dates');

const oid = (id) => new mongoose.Types.ObjectId(id);

/** Consecutive days (ending today or yesterday) with at least one logged lesson. */
function computeStreak(dayKeys) {
  const set = new Set(dayKeys);
  let streak = 0;
  const cursor = new Date();
  if (!set.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1); // today may still be ahead of you
  while (set.has(dayKey(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  return streak;
}

async function overview(userId, weeks) {
  const { start: weekStart, end: weekEnd } = weekRange();
  const historyStart = addDays(weekStart, -7 * (weeks - 1));
  const uid = oid(userId);

  const [perDay, perSubject, taskCounts, subjects, allLessonDays] = await Promise.all([
    Lesson.aggregate([
      { $match: { user: uid, date: { $gte: historyStart } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } }, minutes: { $sum: '$minutes' }, sessions: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Lesson.aggregate([
      { $match: { user: uid, date: { $gte: weekStart, $lt: weekEnd } } },
      { $group: { _id: '$subject', minutes: { $sum: '$minutes' }, sessions: { $sum: 1 } } },
      { $sort: { minutes: -1 } },
    ]),
    Task.aggregate([
      { $match: { user: uid } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Subject.find({ user: userId }).select('name colour weeklyTargetMinutes').lean(),
    Lesson.distinct('date', { user: uid }),
  ]);

  const subjectMap = new Map(subjects.map((s) => [s._id.toString(), s]));
  const minutesByDay = new Map(perDay.map((d) => [d._id, d.minutes]));

  // Dense day series for the chart.
  const series = [];
  for (let d = new Date(historyStart); d < weekEnd; d = addDays(d, 1)) {
    const key = dayKey(d);
    series.push({ day: key, minutes: minutesByDay.get(key) || 0 });
  }

  const tasks = { todo: 0, doing: 0, done: 0 };
  taskCounts.forEach((t) => { tasks[t._id] = t.count; });
  const totalTasks = tasks.todo + tasks.doing + tasks.done;

  const [overdue, dueThisWeek] = await Promise.all([
    Task.countDocuments({ user: uid, status: { $ne: 'done' }, dueDate: { $lt: startOfDay() } }),
    Task.countDocuments({ user: uid, status: { $ne: 'done' }, dueDate: { $gte: weekStart, $lt: weekEnd } }),
  ]);

  return {
    week: { start: weekStart, end: weekEnd },
    weekMinutes: series.filter((s) => s.day >= dayKey(weekStart)).reduce((sum, s) => sum + s.minutes, 0),
    series,
    bySubject: perSubject.map((row) => {
      const subject = subjectMap.get(row._id?.toString());
      return {
        subjectId: row._id?.toString() || null,
        name: subject?.name || 'Unknown',
        colour: subject?.colour || '#94a3b8',
        minutes: row.minutes,
        sessions: row.sessions,
        targetMinutes: subject?.weeklyTargetMinutes || 0,
        percent: subject?.weeklyTargetMinutes ? Math.round((row.minutes / subject.weeklyTargetMinutes) * 100) : null,
      };
    }),
    tasks: { ...tasks, total: totalTasks, completionRate: totalTasks ? Math.round((tasks.done / totalTasks) * 100) : 0, overdue, dueThisWeek },
    streak: computeStreak(allLessonDays.map((d) => dayKey(new Date(d)))),
  };
}

module.exports = { overview };
