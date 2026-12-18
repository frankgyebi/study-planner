'use strict';
const Reminder = require('../models/Reminder');
const ApiError = require('../utils/ApiError');

const list = (userId) =>
  Reminder.find({ user: userId }).sort({ acknowledgedAt: 1, remindAt: 1 }).limit(100);

/** Unacknowledged reminders whose time has passed — polled by the client. */
const due = (userId) =>
  Reminder.find({ user: userId, acknowledgedAt: null, remindAt: { $lte: new Date() } }).sort({ remindAt: 1 });

const create = (userId, data) => Reminder.create({ ...data, user: userId });

async function acknowledge(userId, id) {
  const reminder = await Reminder.findOneAndUpdate(
    { _id: id, user: userId }, { $set: { acknowledgedAt: new Date() } }, { new: true }
  );
  if (!reminder) throw ApiError.notFound('Reminder not found');
  return reminder;
}

async function remove(userId, id) {
  const { deletedCount } = await Reminder.deleteOne({ _id: id, user: userId });
  if (!deletedCount) throw ApiError.notFound('Reminder not found');
}

module.exports = { list, due, create, acknowledge, remove };
