'use strict';
const TimetableSlot = require('../models/TimetableSlot');
const ApiError = require('../utils/ApiError');
const { toMinutes } = require('../utils/dates');

const list = (userId) =>
  TimetableSlot.find({ user: userId }).populate('subject', 'name colour').sort({ day: 1, start: 1 });

/** Two slots clash when they are on the same day and their intervals overlap. */
async function assertNoClash(userId, { day, start, end }, ignoreId = null) {
  const sameDay = await TimetableSlot.find({ user: userId, day, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) })
    .populate('subject', 'name');
  const s = toMinutes(start);
  const e = toMinutes(end);
  const clash = sameDay.find((slot) => s < toMinutes(slot.end) && e > toMinutes(slot.start));
  if (clash) {
    throw ApiError.conflict(
      `That overlaps ${clash.subject?.name || 'another block'} (${clash.start}–${clash.end}). Pick another time.`
    );
  }
}

async function create(userId, data) {
  await assertNoClash(userId, data);
  const slot = await TimetableSlot.create({ ...data, user: userId });
  return slot.populate('subject', 'name colour');
}

async function update(userId, id, data) {
  const slot = await TimetableSlot.findOne({ _id: id, user: userId });
  if (!slot) throw ApiError.notFound('Timetable block not found');
  const merged = { day: data.day ?? slot.day, start: data.start ?? slot.start, end: data.end ?? slot.end };
  if (merged.end <= merged.start) throw ApiError.unprocessable('End time must be after the start time');
  await assertNoClash(userId, merged, id);
  Object.assign(slot, data);
  await slot.save();
  return slot.populate('subject', 'name colour');
}

async function remove(userId, id) {
  const { deletedCount } = await TimetableSlot.deleteOne({ _id: id, user: userId });
  if (!deletedCount) throw ApiError.notFound('Timetable block not found');
}

module.exports = { list, create, update, remove };
