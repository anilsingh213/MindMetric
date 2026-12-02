const express = require('express');
const mongoose = require('mongoose');
const RelaxationActivity = require('../models/RelaxationActivity');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const data = await RelaxationActivity.findOne({ user: req.user._id }).select('favorites sessions updatedAt').lean();
    res.json({ favorites: data?.favorites || [], sessions: data?.sessions || [] });
  } catch (error) { next(error); }
});

router.post('/session', async (req, res, next) => {
  try {
    const activityId = typeof req.body.activityId === 'string' ? req.body.activityId.trim() : '';
    const activityName = typeof req.body.activityName === 'string' ? req.body.activityName.trim() : '';
    const category = typeof req.body.category === 'string' ? req.body.category.trim() : '';
    const durationSeconds = Number(req.body.durationSeconds);
    if (!/^[a-z0-9-]{2,40}$/i.test(activityId) || !activityName || activityName.length > 100 || !category || category.length > 60 || !Number.isInteger(durationSeconds) || durationSeconds < 0 || durationSeconds > 86400) {
      return res.status(400).json({ message: 'Please provide valid relaxation session details.' });
    }
    const data = await RelaxationActivity.findOneAndUpdate(
      { user: req.user._id },
      { $push: { sessions: { $each: [{ activityId, activityName, category, durationSeconds, completedAt: new Date() }], $position: 0, $slice: 100 } } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).select('sessions');
    res.status(201).json({ session: data.sessions[0] });
  } catch (error) { next(error); }
});

router.delete('/session/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid session identifier.' });
    const data = await RelaxationActivity.findOne({ user: req.user._id });
    if (!data) return res.status(404).json({ message: 'Session not found.' });
    const before = data.sessions.length;
    data.sessions = data.sessions.filter(item => String(item._id) !== req.params.id);
    if (data.sessions.length === before) return res.status(404).json({ message: 'Session not found.' });
    await data.save();
    res.status(204).end();
  } catch (error) { next(error); }
});

router.put('/favorites', async (req, res, next) => {
  try {
    const favorites = req.body.favorites;
    const allowed = ['meditation','breathing','sounds','mindfulness','motivation','tips','pmr','journal','stretch','sleep','quick','color','draw'];
    if (!Array.isArray(favorites) || favorites.length > allowed.length || favorites.some(x => !allowed.includes(x))) {
      return res.status(400).json({ message: 'Please provide a valid favorites list.' });
    }
    const data = await RelaxationActivity.findOneAndUpdate(
      { user: req.user._id }, { $set: { favorites: [...new Set(favorites)] } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).select('favorites');
    res.json({ favorites: data.favorites });
  } catch (error) { next(error); }
});

module.exports = router;
