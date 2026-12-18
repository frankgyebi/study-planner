'use strict';
const mongoose = require('mongoose');
const { baseTransform } = require('../utils/toJson');

/** One model covers study tasks, assignments and revision — `kind` separates them. */
const taskSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    details: { type: String, trim: true, maxlength: 1000, default: '' },
    kind: { type: String, enum: ['task', 'assignment', 'revision', 'exam'], default: 'task' },
    status: { type: String, enum: ['todo', 'doing', 'done'], default: 'todo' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    dueDate: { type: Date, default: null },
    estimatedMinutes: { type: Number, min: 0, max: 100000, default: 60 },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

taskSchema.index({ user: 1, status: 1, dueDate: 1 });
taskSchema.index({ user: 1, subject: 1, dueDate: 1 });
taskSchema.index({ user: 1, dueDate: 1 });

taskSchema.pre('save', function syncCompletedAt(next) {
  if (this.isModified('status')) {
    this.completedAt = this.status === 'done' ? (this.completedAt || new Date()) : null;
  }
  next();
});


taskSchema.set('toJSON', { transform: baseTransform(['subject']) });

module.exports = mongoose.model('Task', taskSchema);
