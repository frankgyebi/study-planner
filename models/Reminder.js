'use strict';
const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    message: { type: String, required: true, trim: true, maxlength: 160 },
    remindAt: { type: Date, required: true },
    acknowledgedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Drives "what is due now" polling.
reminderSchema.index({ user: 1, acknowledgedAt: 1, remindAt: 1 });

reminderSchema.set('toJSON', {
  transform(_d, r) {
    r.id = r._id.toString(); r.user = r.user?.toString();
    r.task = r.task?.toString?.() ?? r.task;
    delete r._id; delete r.__v; return r;
  },
});

module.exports = mongoose.model('Reminder', reminderSchema);
