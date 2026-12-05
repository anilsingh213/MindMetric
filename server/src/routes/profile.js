const express = require('express');
const requireAuth = require('../middleware/auth');
const { deleteUserData } = require('../services/userDataCleanup');
const ProfileImage = require('../models/ProfileImage');
const StressAssessment = require('../models/StressAssessment');
const JournalEntry = require('../models/JournalEntry');
const RelaxationActivity = require('../models/RelaxationActivity');
const BehaviorEvent = require('../models/BehaviorEvent');
const GamePlay = require('../models/GamePlay');

const router = express.Router();
router.use(requireAuth);

async function profileUser(user) {
  const storedImage = await ProfileImage.findOne({ user: user._id }).select('+data').lean();
  const profilePhoto = storedImage ? 'data:' + storedImage.contentType + ';base64,' + storedImage.data.toString('base64') : (user.profilePhoto || '');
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
    profilePhoto,
    gender: user.gender || '',
    foodHabits: user.foodHabits || '',
    personalStressTriggers: user.personalStressTriggers || '',
    emergencyContact: user.emergencyContact || ''
  };
}

router.get('/', async (req, res, next) => { try { res.json({ user: await profileUser(req.user) }); } catch (error) { next(error); } });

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
    const cleanPhoto = profilePhoto === undefined ? '' : profilePhoto;
    const cleanText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
    if (!['', 'woman', 'man', 'non-binary', 'self-describe', 'prefer-not'].includes(gender || '')) return res.status(400).json({ message: 'Choose a valid gender option.' });
    if (cleanPhoto && (typeof cleanPhoto !== 'string' ||
      !/^data:image\/(jpeg|png|webp);base64,/.test(cleanPhoto) ||
      cleanPhoto.length > 800000)) {
      return res.status(400).json({ message: 'Please upload a JPG, PNG or WebP image under 500 KB.' });
    }

    req.user.name = cleanName;
    if (cleanPhoto) {
      const match = cleanPhoto.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return res.status(400).json({ message: 'The profile image is invalid.' });
      const imageBuffer = Buffer.from(match[2], 'base64');
      if (!imageBuffer.length || imageBuffer.length > 512 * 1024) return res.status(400).json({ message: 'Profile images must be smaller than 500 KB.' });
      await ProfileImage.findOneAndUpdate({ user: req.user._id }, { $set: { contentType: match[1], data: imageBuffer, updatedAt: new Date() } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    } else if (profilePhoto === '') {
      await ProfileImage.deleteOne({ user: req.user._id });
    }
    req.user.profilePhoto = undefined;
    Object.assign(req.user, values, {
      occupation: cleanOccupation,
      activityLevel: activityLevel || '',
      gender: gender || '',
      foodHabits: cleanText(foodHabits, 240),
      personalStressTriggers: cleanText(personalStressTriggers, 500),
      emergencyContact: cleanText(emergencyContact, 120)
    });
    await req.user.save();
    res.json({ user: await profileUser(req.user) });
  } catch (error) { next(error); }
});

router.get('/export', async (req, res, next) => {
  try {
    const userId = req.user._id;
    const [assessments, journal, relaxation, activity, games, image] = await Promise.all([
      StressAssessment.find({ user: userId }).lean(), JournalEntry.find({ user: userId }).lean(),
      RelaxationActivity.findOne({ user: userId }).lean(), BehaviorEvent.find({ user: userId }).lean(),
      GamePlay.find({ user: userId }).lean(), ProfileImage.findOne({ user: userId }).select('+data contentType updatedAt').lean()
    ]);
    const exported = {
      exportVersion: 1, exportedAt: new Date().toISOString(),
      account: { id: req.user._id, name: req.user.name, email: req.user.email, age: req.user.age, heightCm: req.user.heightCm, weightKg: req.user.weightKg, averageSleepHours: req.user.averageSleepHours, occupation: req.user.occupation, activityLevel: req.user.activityLevel, gender: req.user.gender, foodHabits: req.user.foodHabits, personalStressTriggers: req.user.personalStressTriggers, emergencyContact: req.user.emergencyContact, privacyConsent: req.user.privacyConsent },
      assessments, journal, relaxation, activity, games,
      profileImage: image ? { stored: true, contentType: image.contentType, updatedAt: image.updatedAt, data: 'data:' + image.contentType + ';base64,' + image.data.toString('base64') } : { stored: false }
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mindmetric-data-export.json"');
    res.json(exported);
  } catch (error) { next(error); }
});

router.get('/consent', (req, res) => res.json({ consent: req.user.privacyConsent || { noticeVersion: '', essentialAcceptedAt: null, analytics: false, marketing: false } }));
router.put('/consent', async (req, res, next) => {
  try {
    const body = req.body || {};
    if (typeof body.analytics !== 'boolean' || typeof body.marketing !== 'boolean' || body.essentialAccepted !== true) return res.status(400).json({ message: 'Confirm the privacy notice and provide valid optional consent choices.' });
    req.user.privacyConsent = { noticeVersion: '2026-12-05', essentialAcceptedAt: req.user.privacyConsent?.essentialAcceptedAt || new Date(), analytics: body.analytics, analyticsUpdatedAt: new Date(), marketing: body.marketing, marketingUpdatedAt: new Date() };
    await req.user.save();
    res.json({ consent: req.user.privacyConsent, message: 'Your privacy choices have been saved.' });
  } catch (error) { next(error); }
});

router.delete('/account', async (req, res, next) => {
  try {
    await deleteUserData(req.user._id, { includeAccount: true });
    res.clearCookie('mindmetric_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SAME_SITE === 'none',
      sameSite: process.env.COOKIE_SAME_SITE || 'lax',
      path: '/'
    });
    res.clearCookie('mindmetric_csrf', { httpOnly: false, secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SAME_SITE === 'none', sameSite: process.env.COOKIE_SAME_SITE || 'lax', path: '/api' });
    res.json({ message: 'Your account and associated wellness data have been deleted.' });
  } catch (error) { next(error); }
});

router.delete('/data', async (req, res, next) => {
  try {
    await deleteUserData(req.user._id);
    res.json({ message: 'Your check-ins, journal entries, game history, relaxation session history, app-usage history and stored profile photo have been deleted.' });
  } catch (error) { next(error); }
});

module.exports = router;
