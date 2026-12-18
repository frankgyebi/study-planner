'use strict';
const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    code: { type: String, trim: true, uppercase: true, maxlength: 16, default: '' },
    teacher: { type: String, trim: true, maxlength: 80, default: '' },
    colour: { type: String, default: '#4f46e5', match: /^#[0-9a-fA-F]{6}$/ },
    weeklyTargetMinutes: { type: Number, default: 180, min: 0, max: 10080 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

subjectSchema.index({ user: 1, name: 1 }, { unique: true });
subjectSchema.index({ user: 1, archived: 1 });

subjectSchema.set('toJSON', {
  transform(_d, r) { r.id = r._id.toString(); r.user = r.user?.toString(); delete r._id; delete r.__v; return r; },
});

module.exports = mongoose.model('Subject', subjectSchema);
