const express = require('express');
const CheckIn = require('../models/CheckIn');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const scores = { great: 15, good: 25, okay: 45, low: 65, rough: 82 };

router.post('/', async (req, res, next) => {
  try {
    const mood = req.body.mood;
    if (!Object.hasOwn(scores, mood)) return res.status(400).json({ message: 'Choose a valid mood.' });
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (note.length > 500) return res.status(400).json({ message: 'Note must be 500 characters or fewer.' });

    const checkIn = await CheckIn.create({
      user: req.user._id,
      mood,
      note,
      reflectionScore: scores[mood]
    });
    res.status(201).json({ checkIn });
  } catch (error) { next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 100);
    const checkIns = await CheckIn.find({ user: req.user._id })
      .sort({ createdAt: -1 }).limit(limit).select('-__v');
    res.json({ checkIns });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await CheckIn.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: 'Check-in not found.' });
    res.status(204).end();
  } catch (error) { next(error); }
});

module.exports = router;
