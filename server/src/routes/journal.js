const express = require('express');
const JournalEntry = require('../models/JournalEntry');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.post('/', async (req, res, next) => {
  try {
    const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';
    const prompt = typeof req.body.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!body || body.length > 10000) return res.status(400).json({ message: 'Journal entry must contain 1 to 10,000 characters.' });
    if (prompt.length > 240) return res.status(400).json({ message: 'Prompt must be 240 characters or fewer.' });
    const entry = await JournalEntry.create({ user: req.user._id, body, prompt });
    res.status(201).json({ entry });
  } catch (error) { next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const entries = await JournalEntry.find({ user: req.user._id })
      .sort({ createdAt: -1 }).limit(limit).select('-__v');
    res.json({ entries });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await JournalEntry.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: 'Journal entry not found.' });
    res.status(204).end();
  } catch (error) { next(error); }
});

module.exports = router;
