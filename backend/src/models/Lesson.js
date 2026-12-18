'use strict';
const mongoose = require('mongoose');
const { baseTransform } = require('../utils/toJson');

/** A logged study session / completed lesson — the source of all progress numbers. */
const lessonSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    topic: { type: String, required: true, trim: true, maxlength: 140 },
    date: { type: Date, required: true },
    minutes: { type: Number, required: true, min: 1, max: 1440 },
    confidence: { type: Number, min: 1, max: 5, default: 3 },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { timestamps: true }
);

lessonSchema.index({ user: 1, date: -1 });
lessonSchema.index({ user: 1, subject: 1, date: -1 });


lessonSchema.set('toJSON', { transform: baseTransform(['subject']) });

module.exports = mongoose.model('Lesson', lessonSchema);
