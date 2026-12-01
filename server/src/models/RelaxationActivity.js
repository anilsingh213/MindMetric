const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  activityId: { type: String, required: true, maxlength: 40 },
  activityName: { type: String, required: true, maxlength: 100 },
  category: { type: String, required: true, maxlength: 60 },
  durationSeconds: { type: Number, required: true, min: 0, max: 86400 },
  completedAt: { type: Date, default: Date.now }
}, { _id: true });

const relaxationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  favorites: { type: [String], default: [] },
  sessions: { type: [sessionSchema], default: [] }
}, { timestamps: true });

module.exports = mongoose.model('RelaxationActivity', relaxationSchema);
