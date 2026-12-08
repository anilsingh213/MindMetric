const mongoose = require('mongoose');

const stressAssessmentSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mood: {
    type: String,
    enum: ['great', 'good', 'okay', 'low', 'rough', 'happy', 'relaxed', 'calm', 'neutral', 'sad', 'lonely', 'angry', 'anxious', 'stressed', 'tired', 'excited', 'confused'],
    required: false
  },
  moodLabel: { type: String, default: null },
  pss4Answers: { type: [Number], default: [] },
  pss4Score: { type: Number, min: 0, max: 16, default: null },
  weightedStressIndex: { type: Number, min: 0, max: 100, default: null },
  moodIntensity: { type: Number, min: 1, max: 10, default: null },
  stressIntensity: { type: Number, min: 1, max: 10, default: null },
  dailyPeriod: { type: String, enum: ['Morning', 'Afternoon', 'Evening', null], default: null },
  currentActivity: { type: String, trim: true, maxlength: 100, default: '' },
  thoughtText: { type: String, trim: true, maxlength: 1000, default: '' },
  nlpIndicators: { type: [String], default: [] },
  moodEnergy: { type: String, enum: ['Low', 'Medium', 'High', null], default: null },
  moodTriggers: { type: [String], default: [] },
  moodSessionId: { type: String, default: null },
  moodPhase: { type: String, enum: ['before', 'after', null], default: null },
  completedActivities: { type: [String], default: [] },
  sleepQuality: { type: Number, min: 1, max: 5, required: false },
  workloadLevel: { type: Number, min: 1, max: 5, required: false },
  energyLevel: { type: Number, min: 1, max: 5, required: false },
  tensionLevel: { type: Number, min: 1, max: 5, required: false },
  sleepHours: { type: Number, min: 0, max: 24, default: null },
  bedtime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: null },
  wakeTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: null },
  activityMinutes: { type: Number, min: 0, max: 1440, default: null },
  screenTimeMinutes: { type: Number, min: 0, max: 1440, default: null },
  hydrationMl: { type: Number, min: 0, max: 10000, default: null },
  workLifeBalance: { type: Number, min: 1, max: 5, default: null },
  dailyRoutine: { type: Number, min: 1, max: 5, default: null },
  foodQuality: { type: Number, min: 1, max: 5, default: null },
  mainStressor: {
    type: String,
    enum: ['not-sure', 'work-study', 'relationships', 'money', 'health', 'future', 'other'],
    default: 'not-sure'
  },
  note: { type: String, trim: true, maxlength: 500, default: '' },
  // A self-reflection indicator only; this is not a validated clinical stress score.
  reflectionScore: { type: Number, min: 0, max: 100, default: null },
  // Versioned, optional multi-dimensional assessment. Existing check-ins remain readable.
  assessmentVersion: { type: Number, min: 1, default: 1 },
  idempotencyKey: { type: String, maxlength: 100, default: null },
  multidimensional: { type: mongoose.Schema.Types.Mixed, default: null },
  assessmentSummary: { type: mongoose.Schema.Types.Mixed, default: null },
  textAnalysis: { type: mongoose.Schema.Types.Mixed, default: null }
}, { timestamps: true, collection: 'checkins' });

stressAssessmentSchema.index({ user: 1, createdAt: -1 });
stressAssessmentSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });

module.exports = mongoose.model('StressAssessment', stressAssessmentSchema);
