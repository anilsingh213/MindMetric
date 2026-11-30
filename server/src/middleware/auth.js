const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.mindmetric_token ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : null);

    if (!token) return res.status(401).json({ message: 'Please sign in to continue.' });
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured.');

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('_id name email age heightCm weightKg averageSleepHours occupation activityLevel profilePhoto gender foodHabits personalStressTriggers emergencyContact +sessionVersion');
    if (!user || (payload.ver || 0) !== (user.sessionVersion || 0)) return res.status(401).json({ message: 'Your session is no longer valid. Please sign in again.' });

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    }
    next(error);
  }
}

module.exports = requireAuth;
