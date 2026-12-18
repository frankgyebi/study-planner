'use strict';
const mongoose = require('mongoose');
const Goal = require('../models/Goal');
const Lesson = require('../models/Lesson');
const { dayKey, startOfDay, endOfDay } = require('../utils/dates');

/** The goal for one day plus the minutes actually logged against it. */
async function forDay(userId, day) {
  const key = day || dayKey();
  const date = new Date(`${key}T00:00:00`);
  const [goal, logged] = await Promise.all([
    Goal.findOne({ user: userId, day: key }),
    Lesson.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(userId),
          date: { $gte: startOfDay(date), $lt: endOfDay(date) },
        },
      },
      { $group: { _id: null, minutes: { $sum: '$minutes' } } },
    ]),
  ]);

  const achievedMinutes = logged[0]?.minutes || 0;
  const targetMinutes = goal?.targetMinutes || 0;
  return {
    day: key,
    targetMinutes,
    note: goal?.note || '',
    achievedMinutes,
    percent: targetMinutes ? Math.round((achievedMinutes / targetMinutes) * 100) : 0,
    met: targetMinutes > 0 && achievedMinutes >= targetMinutes,
  };
}

const upsert = (userId, { day, targetMinutes, note }) =>
  Goal.findOneAndUpdate(
    { user: userId, day },
    { $set: { targetMinutes, note } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

module.exports = { forDay, upsert };
