'use strict';
const mongoose = require('mongoose');

/** Daily study target in minutes. One per user per day. */
const goalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    targetMinutes: { type: Number, required: true, min: 5, max: 1440 },
    note: { type: String, trim: true, maxlength: 140, default: '' },
  },
  { timestamps: true }
);

goalSchema.index({ user: 1, day: 1 }, { unique: true });

goalSchema.set('toJSON', {
  transform(_d, r) { r.id = r._id.toString(); r.user = r.user?.toString(); delete r._id; delete r.__v; return r; },
});

module.exports = mongoose.model('Goal', goalSchema);
