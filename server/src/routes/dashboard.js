const express = require('express');
const StressAssessment = require('../models/StressAssessment');
const JournalEntry = require('../models/JournalEntry');
const GamePlay = require('../models/GamePlay');
const RelaxationActivity = require('../models/RelaxationActivity');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const user = req.user._id;
    const since = new Date();
    since.setDate(since.getDate() - 6);
    since.setHours(0, 0, 0, 0);
    const [latestCheckIn, checkInCount, journalCount, gameDoc, relaxationDoc, weeklyCheckIns] = await Promise.all([
      StressAssessment.findOne({ user, assessmentVersion: { $ne: 2 } }).sort({ createdAt: -1 }).select('mood reflectionScore weightedStressIndex sleepHours createdAt'),
      StressAssessment.countDocuments({ user, assessmentVersion: { $ne: 2 } }),
      JournalEntry.countDocuments({ user }),
      GamePlay.findOne({ user }).select('sessions').lean(),
      RelaxationActivity.findOne({ user }).select('sessions').lean(),
      StressAssessment.find({ user, assessmentVersion: { $ne: 2 }, createdAt: { $gte: since } }).sort({ createdAt: 1 }).select('reflectionScore weightedStressIndex createdAt')
    ]);
    const dailyTrend = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(since);
      date.setDate(since.getDate() + index);
      const rows = weeklyCheckIns.filter(item => item.createdAt.toDateString() === date.toDateString());
      const values = rows.map(item => item.weightedStressIndex ?? item.reflectionScore).filter(Number.isFinite);
      return {
        date: date.toISOString().slice(0, 10),
        checkIns: rows.length,
        averageStressIndex: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null
      };
    });
    res.json({
      latestCheckIn,
      totals: {
        checkIns: checkInCount,
        journalEntries: journalCount,
        gameSessions: (gameDoc?.sessions || []).length,
        relaxationSessions: (relaxationDoc?.sessions || []).length
      },
      dailyTrend,
      generatedAt: new Date().toISOString()
    });
  } catch (error) { next(error); }
});

module.exports = router;
