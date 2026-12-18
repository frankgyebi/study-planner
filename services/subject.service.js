'use strict';
const Subject = require('../models/Subject');
const Task = require('../models/Task');
const Lesson = require('../models/Lesson');
const TimetableSlot = require('../models/TimetableSlot');
const ApiError = require('../utils/ApiError');

const list = (userId) => Subject.find({ user: userId }).sort({ archived: 1, name: 1 });

async function create(userId, data) {
  const existing = await Subject.findOne({ user: userId, name: data.name });
  if (existing) throw ApiError.conflict(`You already have a subject called "${data.name}"`);
  return Subject.create({ ...data, user: userId });
}

async function getOwned(userId, id) {
  const subject = await Subject.findOne({ _id: id, user: userId });
  if (!subject) throw ApiError.notFound('Subject not found');
  return subject;
}

async function update(userId, id, data) {
  const subject = await getOwned(userId, id);
  Object.assign(subject, data);
  await subject.save();
  return subject;
}

/** Deleting a subject detaches its tasks and removes its timetable slots and lessons. */
async function remove(userId, id) {
  await getOwned(userId, id);
  await Promise.all([
    Task.updateMany({ user: userId, subject: id }, { $set: { subject: null } }),
    TimetableSlot.deleteMany({ user: userId, subject: id }),
    Lesson.deleteMany({ user: userId, subject: id }),
  ]);
  await Subject.deleteOne({ _id: id, user: userId });
}

module.exports = { list, create, update, remove, getOwned };
