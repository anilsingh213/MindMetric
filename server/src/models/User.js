const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 60
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.']
  },
  // Store only a bcrypt hash. Never accept or return a plaintext password.
  passwordHash: {
    type: String,
    required: true,
    select: false
  },
  resetPasswordTokenHash: { type: String, select: false },
  resetPasswordExpires: { type: Date, select: false },
  sessionVersion: { type: Number, default: 0, select: false },
  age: { type: Number, min: 13, max: 120, default: null },
  heightCm: { type: Number, min: 80, max: 250, default: null },
  weightKg: { type: Number, min: 20, max: 400, default: null },
  averageSleepHours: { type: Number, min: 0, max: 24, default: null },
  occupation: { type: String, trim: true, maxlength: 80, default: '' },
  activityLevel: { type: String, enum: ['', 'low', 'moderate', 'high'], default: '' },
  profilePhoto: { type: String, maxlength: 800000, default: '', select: false },
  privacyConsent: {
    noticeVersion: { type: String, default: '' },
    essentialAcceptedAt: { type: Date, default: null },
    analytics: { type: Boolean, default: false },
    analyticsUpdatedAt: { type: Date, default: null },
    marketing: { type: Boolean, default: false },
    marketingUpdatedAt: { type: Date, default: null }
  },
  gender: { type: String, enum: ['', 'woman', 'man', 'non-binary', 'self-describe', 'prefer-not'], default: '' },
  foodHabits: { type: String, trim: true, maxlength: 240, default: '' },
  personalStressTriggers: { type: String, trim: true, maxlength: 500, default: '' },
  emergencyContact: { type: String, trim: true, maxlength: 120, default: '' }
}, { timestamps: true });

userSchema.index({ email: 1 }, { unique: true });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
