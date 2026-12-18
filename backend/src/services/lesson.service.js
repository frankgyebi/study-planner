'use strict';
const Lesson = require('../models/Lesson');
const ApiError = require('../utils/ApiError');

async function list(userId, query) {
  const filter = { user: userId };
  if (query.subject) filter.subject = query.subject;
  if (query.from || query.to) {
    filter.date = {};
    if (query.from) filter.date.$gte = query.from;
    if (query.to) filter.date.$lte = query.to;
  }
  const items = await Lesson.find(filter).populate('subject', 'name colour').sort({ date: -1 }).limit(query.limit);
  const totalMinutes = items.reduce((sum, l) => sum + l.minutes, 0);
  return { items: items.map((l) => l.toJSON()), total: items.length, totalMinutes };
}

const create = async (userId, data) =>
  (await Lesson.create({ ...data, user: userId, date: data.date || new Date() })).populate('subject', 'name colour');

async function remove(userId, id) {
  const { deletedCount } = await Lesson.deleteOne({ _id: id, user: userId });
  if (!deletedCount) throw ApiError.notFound('Lesson not found');
}

module.exports = { list, create, remove };
