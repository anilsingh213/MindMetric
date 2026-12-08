const mongoose = require('mongoose');

const habitLogSchema = new mongoose.Schema({
  date: { type: String, required: true, match: /^\\d{4}-\\d{2}-\\d{2}$/ },
  completedAt: { type: Date, default: Date.now },
  note: { type: String, maxlength: 240, default: '' }
}, { _id: false });

const habitSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  category: { type: String, enum: ['mindfulness','movement','sleep','hydration','social','learning','other'], default: 'other' },
  frequency: { type: String, enum: ['daily','weekdays','weekly'], default: 'daily' },
  targetPerWeek: { type: Number, min: 1, max: 7, default: 7 },
  color: { type: String, match: /^#[0-9a-fA-F]{6}$/, default: '#7c3aed' },
  archived: { type: Boolean, default: false },
  logs: { type: [habitLogSchema], default: [] }
}, { timestamps: true });

habitSchema.index({ user: 1, archived: 1, createdAt: -1 });
module.exports = mongoose.models.Habit || mongoose.model('Habit', habitSchema);
