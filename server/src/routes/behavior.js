const express = require('express');
const BehaviorEvent = require('../models/BehaviorEvent');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.post('/event', async (req, res, next) => {
  try {
    const { eventType, label = '', localDate, localHour } = req.body || {};
    if (!['session_start', 'activity'].includes(eventType)) {
      return res.status(400).json({ message: 'Invalid behavior event type.' });
    }
    if (typeof label !== 'string' || label.length > 80) {
      return res.status(400).json({ message: 'Event label must be 80 characters or fewer.' });
    }
    if (typeof localDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(localDate) || Number.isNaN(Date.parse(localDate + 'T00:00:00Z'))) {
      return res.status(400).json({ message: 'A valid local date is required.' });
    }
    if (!Number.isInteger(localHour) || localHour < 0 || localHour > 23) {
      return res.status(400).json({ message: 'Local hour must be between 0 and 23.' });
    }
    const event = await BehaviorEvent.create({
      user: req.user._id, eventType, label: label.trim(), localDate, localHour
    });
    const overflow = await BehaviorEvent.find({ user: req.user._id }).sort({ createdAt: -1 }).skip(1000).select('_id').lean();
    if (overflow.length) await BehaviorEvent.deleteMany({ user: req.user._id, _id: { $in: overflow.map(x => x._id) } });
    res.status(201).json({ eventId: event._id });
  } catch (error) { next(error); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 29);
    const events = await BehaviorEvent.find({ user: req.user._id, createdAt: { $gte: since } })
      .sort({ createdAt: -1 }).select('eventType localDate localHour createdAt').lean();
    const activeDays = [...new Set(events.map(x => x.localDate))].length;
    const lateNightSessions = events.filter(x => x.eventType === 'session_start' && x.localHour >= 1 && x.localHour <= 4).length;
    const sessionCount = events.filter(x => x.eventType === 'session_start').length;
    const daily = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (29 - i));
      const date = [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
      return { date, active: events.some(x => x.localDate === date) };
    });
    res.json({
      periodDays: 30, activeDays, consistencyPercent: Math.round(activeDays / 30 * 100),
      sessionCount, lateNightSessions,
      lateNightPercent: sessionCount ? Math.round(lateNightSessions / sessionCount * 100) : null,
      daily, disclaimer: 'Activity tracking records app session times and feature use only. It does not monitor other apps or device activity.'
    });
  } catch (error) { next(error); }
});

module.exports = router;
