const express = require('express');
const requireAuth = require('../middleware/auth');
const StressAssessment = require('../models/StressAssessment');
const JournalEntry = require('../models/JournalEntry');
const RelaxationActivity = require('../models/RelaxationActivity');
const BehaviorEvent = require('../models/BehaviorEvent');
const User = require('../models/User');

const router = express.Router();
router.use(requireAuth);

function profileUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    age: user.age ?? null,
    heightCm: user.heightCm ?? null,
    weightKg: user.weightKg ?? null,
    averageSleepHours: user.averageSleepHours ?? null,
    occupation: user.occupation || '',
    activityLevel: user.activityLevel || '',
    profilePhoto: user.profilePhoto || '',
    gender: user.gender || '',
    foodHabits: user.foodHabits || '',
    personalStressTriggers: user.personalStressTriggers || '',
    emergencyContact: user.emergencyContact || ''
  };
}

router.get('/', (req, res) => res.json({ user: profileUser(req.user) }));

router.put('/', async (req, res, next) => {
  try {
    const { name, age, heightCm, weightKg, averageSleepHours, occupation, activityLevel, profilePhoto, gender, foodHabits, personalStressTriggers, emergencyContact } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (cleanName.length < 2 || cleanName.length > 60) {
      return res.status(400).json({ message: 'Name must be between 2 and 60 characters.' });
    }
    const optionalNumber = (value, min, max) => {
      if (value === '' || value === null || value === undefined) return null;
      const number = Number(value);
      return Number.isFinite(number) && number >= min && number <= max ? number : NaN;
    };
    const values = {
      age: optionalNumber(age, 13, 120),
      heightCm: optionalNumber(heightCm, 80, 250),
      weightKg: optionalNumber(weightKg, 20, 400),
      averageSleepHours: optionalNumber(averageSleepHours, 0, 24)
    };
    if (Object.values(values).some(Number.isNaN)) {
      return res.status(400).json({ message: 'Please check the age, height, weight and sleep values.' });
    }
    const cleanOccupation = typeof occupation === 'string' ? occupation.trim() : '';
    if (cleanOccupation.length > 80) return res.status(400).json({ message: 'Occupation must be 80 characters or fewer.' });
    if (!['', 'low', 'moderate', 'high'].includes(activityLevel || '')) {
      return res.status(400).json({ message: 'Choose a valid activity level.' });
    }
    const cleanPhoto = profilePhoto === undefined ? req.user.profilePhoto || '' : profilePhoto;
    const cleanText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
    if (!['', 'woman', 'man', 'non-binary', 'self-describe', 'prefer-not'].includes(gender || '')) return res.status(400).json({ message: 'Choose a valid gender option.' });
    if (cleanPhoto && (typeof cleanPhoto !== 'string' ||
      !/^data:image\/(jpeg|png|webp);base64,/.test(cleanPhoto) ||
      cleanPhoto.length > 800000)) {
      return res.status(400).json({ message: 'Please upload a JPG, PNG or WebP image under 500 KB.' });
    }

    req.user.name = cleanName;
    Object.assign(req.user, values, {
      occupation: cleanOccupation,
      activityLevel: activityLevel || '',
      profilePhoto: cleanPhoto,
      gender: gender || '',
      foodHabits: cleanText(foodHabits, 240),
      personalStressTriggers: cleanText(personalStressTriggers, 500),
      emergencyContact: cleanText(emergencyContact, 120)
    });
    await req.user.save();
    res.json({ user: profileUser(req.user) });
  } catch (error) { next(error); }
});

router.delete('/account', async (req, res, next) => {
  try {
    await Promise.all([
      StressAssessment.deleteMany({ user: req.user._id }),
      JournalEntry.deleteMany({ user: req.user._id }),
      RelaxationActivity.deleteMany({ user: req.user._id }),
      BehaviorEvent.deleteMany({ user: req.user._id })
    ]);
    await User.deleteOne({ _id: req.user._id });
    res.clearCookie('mindmetric_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SAME_SITE === 'none',
      sameSite: process.env.COOKIE_SAME_SITE || 'lax',
      path: '/'
    });
    res.json({ message: 'Your account and associated wellness data have been deleted.' });
  } catch (error) { next(error); }
});

router.delete('/data', async (req, res, next) => {
  try {
    await Promise.all([StressAssessment.deleteMany({ user: req.user._id }), JournalEntry.deleteMany({ user: req.user._id }), RelaxationActivity.updateOne({ user: req.user._id }, { $set: { sessions: [] } }), BehaviorEvent.deleteMany({ user: req.user._id })]);
    res.json({ message: 'Your check-ins, journal entries, relaxation session history and app-usage history have been deleted.' });
  } catch (error) { next(error); }
});

module.exports = router;
