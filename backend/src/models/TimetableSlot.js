'use strict';
const mongoose = require('mongoose');
const { baseTransform } = require('../utils/toJson');

/** A recurring weekly study/class block. Times are local "HH:MM" strings. */
const slotSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    day: { type: Number, required: true, min: 0, max: 6 }, // 0 = Monday
    start: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    end: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    location: { type: String, trim: true, maxlength: 80, default: '' },
    kind: { type: String, enum: ['class', 'study', 'lab', 'tutorial'], default: 'study' },
  },
  { timestamps: true }
);

slotSchema.index({ user: 1, day: 1, start: 1 });


slotSchema.set('toJSON', { transform: baseTransform(['subject']) });

module.exports = mongoose.model('TimetableSlot', slotSchema);
