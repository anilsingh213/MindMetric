const express = require('express');
const StressAssessment = require('../models/StressAssessment');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/weekly', async (req, res, next) => {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 6);
    since.setHours(0, 0, 0, 0);

    const assessments = await StressAssessment.find({
      user: req.user._id,
      createdAt: { $gte: since }
    }).sort({ createdAt: 1 }).select('mood reflectionScore sleepQuality workloadLevel energyLevel tensionLevel sleepHours bedtime wakeTime activityMinutes screenTimeMinutes hydrationMl workLifeBalance dailyRoutine foodQuality moodIntensity stressIntensity moodTriggers moodLabel mainStressor createdAt');

    const averageReflectionScore = assessments.length
      ? Math.round(assessments.reduce((sum, item) => sum + item.reflectionScore, 0) / assessments.length)
      : null;

    res.json({
      period: { from: since, to: new Date() },
      totalCheckIns: assessments.length,
      totalAssessments: assessments.length,
      averageReflectionScore,
      checkIns: assessments,
      assessments,
      disclaimer: 'Reflective summary only; not a validated clinical assessment or diagnosis.'
    });
  } catch (error) { next(error); }
});

module.exports = router;
