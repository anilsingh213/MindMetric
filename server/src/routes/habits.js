const express = require('express');
const mongoose = require('mongoose');
const Habit = require('../models/Habit');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const validCategories = ['mindfulness','movement','sleep','hydration','social','learning','other'];
const validFrequencies = ['daily','weekdays','weekly'];
const safeDate = value => /^\\d{4}-\\d{2}-\\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value + 'T00:00:00Z'));

function streakFor(logs) {
  const days = new Set((logs || []).map(log => log.date));
  let cursor = new Date();
  cursor.setUTCHours(0,0,0,0);
  const today = cursor.toISOString().slice(0,10);
  if (!days.has(today)) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (days.has(cursor.toISOString().slice(0,10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
function serialize(habit) {
  const item = habit.toObject ? habit.toObject() : habit;
  return { ...item, streak: streakFor(item.logs), completedToday: (item.logs || []).some(log => log.date === new Date().toISOString().slice(0,10)) };
}

router.get('/', async (req, res, next) => {
  try {
    const habits = await Habit.find({ user: req.user._id, archived: false }).sort({ createdAt: -1 }).limit(50);
    res.json({ habits: habits.map(serialize) });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const category = req.body.category || 'other';
    const frequency = req.body.frequency || 'daily';
    const targetPerWeek = Number(req.body.targetPerWeek ?? 7);
    const color = req.body.color || '#7c3aed';
    if (name.length < 2 || name.length > 60) return res.status(400).json({ message: 'Habit name must contain 2 to 60 characters.' });
    if (!validCategories.includes(category) || !validFrequencies.includes(frequency)) return res.status(400).json({ message: 'Choose a valid habit category and frequency.' });
    if (!Number.isInteger(targetPerWeek) || targetPerWeek < 1 || targetPerWeek > 7) return res.status(400).json({ message: 'Weekly target must be between 1 and 7.' });
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return res.status(400).json({ message: 'Choose a valid habit color.' });
    const habit = await Habit.create({ user: req.user._id, name, category, frequency, targetPerWeek, color });
    res.status(201).json({ habit: serialize(habit) });
  } catch (error) { next(error); }
});

router.post('/:id/complete', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid habit identifier.' });
    const date = req.body.date || new Date().toISOString().slice(0,10);
    if (!safeDate(date)) return res.status(400).json({ message: 'Date must use YYYY-MM-DD format.' });
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (note.length > 240) return res.status(400).json({ message: 'Completion note must be 240 characters or fewer.' });
    const habit = await Habit.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id, archived: false, 'logs.date': { $ne: date } },
      { $push: { logs: { date, completedAt: new Date(), note } } },
      { new: true, runValidators: true }
    );
    if (!habit) {
      const existing = await Habit.findOne({ _id: req.params.id, user: req.user._id, archived: false });
      if (!existing) return res.status(404).json({ message: 'Habit not found.' });
      return res.status(200).json({ habit: serialize(existing), alreadyCompleted: true });
    }
    res.json({ habit: serialize(habit), alreadyCompleted: false });
  } catch (error) { next(error); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid habit identifier.' });
    const allowed = ['name','category','frequency','targetPerWeek','color','archived'];
    const updates = {};
    for (const key of allowed) if (req.body[key] !== undefined) updates[key] = req.body[key];
    if (updates.name !== undefined && (typeof updates.name !== 'string' || updates.name.trim().length < 2 || updates.name.trim().length > 60)) return res.status(400).json({ message: 'Habit name must contain 2 to 60 characters.' });
    if (updates.category !== undefined && !validCategories.includes(updates.category)) return res.status(400).json({ message: 'Invalid habit category.' });
    if (updates.frequency !== undefined && !validFrequencies.includes(updates.frequency)) return res.status(400).json({ message: 'Invalid habit frequency.' });
    if (updates.targetPerWeek !== undefined && (!Number.isInteger(updates.targetPerWeek) || updates.targetPerWeek < 1 || updates.targetPerWeek > 7)) return res.status(400).json({ message: 'Weekly target must be between 1 and 7.' });
    if (updates.color !== undefined && (typeof updates.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(updates.color))) return res.status(400).json({ message: 'Invalid habit color.' });
    if (updates.archived !== undefined && typeof updates.archived !== 'boolean') return res.status(400).json({ message: 'Archived must be a boolean.' });
    if (updates.name) updates.name = updates.name.trim();
    const habit = await Habit.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { $set: updates }, { new: true, runValidators: true });
    if (!habit) return res.status(404).json({ message: 'Habit not found.' });
    res.json({ habit: serialize(habit) });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid habit identifier.' });
    const result = await Habit.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: 'Habit not found.' });
    res.status(204).end();
  } catch (error) { next(error); }
});

module.exports = router;
