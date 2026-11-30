const express = require('express');
const mongoose = require('mongoose');
const StressAssessment = require('../models/StressAssessment');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const moods = ['great', 'good', 'okay', 'low', 'rough'];
const stressors = ['not-sure', 'work-study', 'relationships', 'money', 'health', 'future', 'other'];

function isRating(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

function calculateReflectionScore({ mood, sleepQuality, workloadLevel, energyLevel, tensionLevel }) {
  const moodFactor = { great: 1, good: 2, okay: 3, low: 4, rough: 5 }[mood];
  const raw = moodFactor * 30 + sleepQuality * 20 + workloadLevel * 20
    + (6 - energyLevel) * 15 + tensionLevel * 15;
  return Math.max(0, Math.min(100, Math.round((raw - 100) / 4)));
}

router.post('/', async (req, res, next) => {
  try {
    const { mood } = req.body;
    if (!moods.includes(mood)) {
      return res.status(400).json({ message: 'Choose a valid mood.' });
    }

    // Defaults preserve compatibility with older clients that submit only mood and note.
    const ratings = {
      sleepQuality: req.body.sleepQuality ?? 3,
      workloadLevel: req.body.workloadLevel ?? 3,
      energyLevel: req.body.energyLevel ?? 3,
      tensionLevel: req.body.tensionLevel ?? 3
    };
    if (!Object.values(ratings).every(isRating)) {
      return res.status(400).json({ message: 'Assessment ratings must be whole numbers from 1 to 5.' });
    }

    const mainStressor = req.body.mainStressor ?? 'not-sure';
    if (!stressors.includes(mainStressor)) {
      return res.status(400).json({ message: 'Choose a valid main stressor.' });
    }

    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (note.length > 500) {
      return res.status(400).json({ message: 'Note must be 500 characters or fewer.' });
    }

    const optionalNumber = (value, min, max) => {
      if (value === '' || value === null || value === undefined) return null;
      const number = Number(value);
      return Number.isFinite(number) && number >= min && number <= max ? number : NaN;
    };
    const sleepHours = optionalNumber(req.body.sleepHours, 0, 24);
    const activityMinutes = optionalNumber(req.body.activityMinutes, 0, 1440);
    const foodQuality = optionalNumber(req.body.foodQuality, 1, 5);
    if ([sleepHours, activityMinutes, foodQuality].some(Number.isNaN)) {
      return res.status(400).json({ message: 'Check sleep, activity and food values.' });
    }
    const assessmentData = { mood, ...ratings };
    const assessment = await StressAssessment.create({
      user: req.user._id,
      ...assessmentData,
      mainStressor,
      sleepHours,
      activityMinutes,
      foodQuality,
      note,
      reflectionScore: calculateReflectionScore(assessmentData)
    });

    // Keep the existing /api/checkins contract so existing clients do not break.
    res.status(201).json({ checkIn: assessment, assessment });
  } catch (error) { next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 100);
    const checkIns = await StressAssessment.find({ user: req.user._id })
      .sort({ createdAt: -1 }).limit(limit).select('-__v');
    res.json({ checkIns, assessments: checkIns });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid resource identifier.' });
    }
    const result = await StressAssessment.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: 'Check-in not found.' });
    res.status(204).end();
  } catch (error) { next(error); }
});

module.exports = router;
