const express = require('express');
const CheckIn = require('../models/CheckIn');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/weekly', async (req, res, next) => {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 6);
    since.setHours(0, 0, 0, 0);

    const checkIns = await CheckIn.find({
      user: req.user._id,
      createdAt: { $gte: since }
    }).sort({ createdAt: 1 }).select('mood reflectionScore createdAt');

    const averageReflectionScore = checkIns.length
      ? Math.round(checkIns.reduce((sum, item) => sum + item.reflectionScore, 0) / checkIns.length)
      : null;

    res.json({
      period: { from: since, to: new Date() },
      totalCheckIns: checkIns.length,
      averageReflectionScore,
      checkIns,
      disclaimer: 'Reflective summary only; not a clinical assessment or diagnosis.'
    });
  } catch (error) { next(error); }
});

module.exports = router;
