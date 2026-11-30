const express = require('express');
const requireAuth = require('../middleware/auth');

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
    profilePhoto: user.profilePhoto || ''
  };
}

router.get('/', (req, res) => res.json({ user: profileUser(req.user) }));

router.put('/', async (req, res, next) => {
  try {
    const { name, age, heightCm, weightKg, averageSleepHours, occupation, activityLevel, profilePhoto } = req.body || {};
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
    if (cleanPhoto && (typeof cleanPhoto !== 'string' ||
      !/^data:image\/(jpeg|png|webp);base64,/.test(cleanPhoto) ||
      cleanPhoto.length > 800000)) {
      return res.status(400).json({ message: 'Please upload a JPG, PNG or WebP image under 500 KB.' });
    }

    req.user.name = cleanName;
    Object.assign(req.user, values, {
      occupation: cleanOccupation,
      activityLevel: activityLevel || '',
      profilePhoto: cleanPhoto
    });
    await req.user.save();
    res.json({ user: profileUser(req.user) });
  } catch (error) { next(error); }
});

module.exports = router;
