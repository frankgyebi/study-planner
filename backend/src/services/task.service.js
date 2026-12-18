'use strict';
const Task = require('../models/Task');
const ApiError = require('../utils/ApiError');
const { startOfDay, endOfDay, weekRange } = require('../utils/dates');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildFilter(userId, q) {
  const filter = { user: userId };
  if (q.status) filter.status = q.status;
  if (q.kind) filter.kind = q.kind;
  if (q.subject) filter.subject = q.subject;
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ title: rx }, { details: rx }];
  }
  const now = new Date();
  if (q.due === 'overdue') { filter.dueDate = { $lt: startOfDay(now) }; filter.status = { $ne: 'done' }; }
  if (q.due === 'today') filter.dueDate = { $gte: startOfDay(now), $lt: endOfDay(now) };
  if (q.due === 'week') { const { start, end } = weekRange(now); filter.dueDate = { $gte: start, $lt: end }; }
  if (q.due === 'upcoming') { filter.dueDate = { $gte: startOfDay(now) }; filter.status = { $ne: 'done' }; }
  return filter;
}

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

async function list(userId, query) {
  const sortMap = {
    dueDate: { dueDate: 1, priority: 1 }, '-dueDate': { dueDate: -1 },
    createdAt: { createdAt: 1 }, '-createdAt': { createdAt: -1 },
  };
  const tasks = await Task.find(buildFilter(userId, query))
    .populate('subject', 'name colour')
    .sort(query.sort === 'priority' ? { status: 1 } : sortMap[query.sort])
    .limit(query.limit);

  const items = tasks.map((t) => t.toJSON());
  // Tasks without a due date sort last; priority sorting happens in memory (tiny result sets).
  if (query.sort === 'priority') items.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  else if (query.sort === 'dueDate') items.sort((a, b) => (a.dueDate ? 0 : 1) - (b.dueDate ? 0 : 1));

  const counts = items.reduce((acc, t) => { acc[t.status] += 1; return acc; }, { todo: 0, doing: 0, done: 0 });
  return { items, counts, total: items.length };
}

const create = async (userId, data) =>
  (await Task.create({ ...data, user: userId })).populate('subject', 'name colour');

async function getOwned(userId, id) {
  const task = await Task.findOne({ _id: id, user: userId });
  if (!task) throw ApiError.notFound('Task not found');
  return task;
}

async function update(userId, id, data) {
  const task = await getOwned(userId, id);
  Object.assign(task, data);
  await task.save();
  return task.populate('subject', 'name colour');
}

async function remove(userId, id) {
  const { deletedCount } = await Task.deleteOne({ _id: id, user: userId });
  if (!deletedCount) throw ApiError.notFound('Task not found');
}

/** Cycles todo -> doing -> done -> todo, keeping completedAt in step. */
async function cycleStatus(userId, id) {
  const task = await getOwned(userId, id);
  task.status = { todo: 'doing', doing: 'done', done: 'todo' }[task.status];
  await task.save();
  return task.populate('subject', 'name colour');
}

module.exports = { list, create, update, remove, getOwned, cycleStatus };
