const mongoose = require('mongoose');

const behaviorEventSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  eventType: { type: String, enum: ['session_start', 'activity'], required: true },
  label: { type: String, trim: true, maxlength: 80, default: '' },
  localDate: { type: String, required: true, match: /^\\d{4}-\\d{2}-\\d{2}$/ },
  localHour: { type: Number, min: 0, max: 23, required: true }
}, { timestamps: true });

behaviorEventSchema.index({ user: 1, createdAt: -1 });
module.exports = mongoose.model('BehaviorEvent', behaviorEventSchema);
