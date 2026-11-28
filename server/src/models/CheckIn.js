const mongoose = require('mongoose');

const checkInSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  mood: { type: String, enum: ['great', 'good', 'okay', 'low', 'rough'], required: true },
  note: { type: String, trim: true, maxlength: 500, default: '' },
  // Reflective prompt only; not a clinical or validated stress measurement.
  reflectionScore: { type: Number, min: 0, max: 100, required: true }
}, { timestamps: true });

checkInSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('CheckIn', checkInSchema);
