const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const User = require('../models/User');
const requireAuth = require('../middleware/auth');
const { issueCsrf } = require('../middleware/csrf');

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again in 15 minutes.' }
});
const resetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many password reset requests. Try again later.' }
});

function cookieOptions(remember = true) {
  const sameSite = process.env.COOKIE_SAME_SITE || 'lax';
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' || sameSite === 'none',
    sameSite,
    path: '/'
  };
  if (remember) options.maxAge = 7 * 24 * 60 * 60 * 1000;
  return options;
}
function issueSession(user, res, remember = true) {
  const token = jwt.sign(
    { sub: user._id.toString(), ver: user.sessionVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: remember ? '7d' : '12h' }
  );
  res.cookie('mindmetric_token', token, cookieOptions(remember));
}
function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email };
}
function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && password.length <= 72 && Buffer.byteLength(password, 'utf8') <= 72 &&
    /[a-z]/.test(password) && /[A-Z]/.test(password) &&
    /\d/.test(password) && /[^A-Za-z0-9\s]/.test(password);
}
function passwordMessage() {
  return 'Use 8–72 characters with at least one uppercase letter, one lowercase letter, one number and one special character.';
}
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
async function sendResetEmail(user, resetUrl) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    throw new Error('Password reset email is not configured (RESEND_API_KEY / EMAIL_FROM).');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [user.email],
      subject: 'Reset your MindMetric password',
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;color:#17251f"><p style="color:#477354;font-weight:bold">mindmetric.</p><h1 style="font-size:25px">A fresh start is one click away.</h1><p>Hi ${escapeHtml(user.name)},</p><p>We received a request to reset your MindMetric password. This link expires in 15 minutes.</p><p><a href="${resetUrl}" style="display:inline-block;background:#245b45;color:#fff;padding:13px 20px;border-radius:10px;text-decoration:none">Reset password</a></p><p>If you didn't request this, you can safely ignore this email.</p></div>`
    })
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Resend email failed: ${response.status} ${detail}`);
  }
}

router.get('/csrf', (req, res) => res.json({ csrfToken: issueCsrf(req, res) }));

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (name.length < 2 || name.length > 60) return res.status(400).json({ message: 'Name must be between 2 and 60 characters.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ message: 'Enter a valid email address.' });
    if (!validPassword(password)) return res.status(400).json({ message: passwordMessage() });
    if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists. Try signing in instead.' });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash });
    issueSession(user, res);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'An account with this email already exists. Try signing in instead.' });
    next(error);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const user = await User.findOne({ email }).select('+passwordHash +sessionVersion');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    // Rotate the session version on login so any previously issued token is revoked.
    user.sessionVersion = (user.sessionVersion || 0) + 1;
    await user.save();
    const remember = req.body.remember !== false;
    issueSession(user, res, remember);
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

router.post('/forgot-password', resetLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const generic = { message: 'If an account exists for that email, a reset link will be sent shortly.' };
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !process.env.CLIENT_APP_URL) {
      return res.status(503).json({ message: 'Password reset email is not configured yet. Please try again later.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.json(generic);
    const user = await User.findOne({ email });
    if (!user) return res.json(generic);

    const token = crypto.randomBytes(32).toString('hex');
    user.resetPasswordTokenHash = hashToken(token);
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const appUrl = process.env.CLIENT_APP_URL;
    if (!appUrl) throw new Error('CLIENT_APP_URL is not configured.');
    const resetUrl = `${appUrl.replace(/\/$/, '')}/#reset=${encodeURIComponent(token)}&email=${encodeURIComponent(user.email)}`;
    await sendResetEmail(user, resetUrl);
    return res.json(generic);
  } catch (error) {
    // Never expose whether an email exists or return the reset token to the browser.
    console.error('Password reset email could not be sent:', error.message);
    return res.json({ message: 'If an account exists for that email, a reset link will be sent shortly. If it does not arrive, contact support.' });
  }
});

router.post('/reset-password', resetLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const token = typeof req.body.token === 'string' ? req.body.token : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!validPassword(password)) return res.status(400).json({ message: passwordMessage() });
    if (!token || token.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });
    }
    const user = await User.findOne({
      email,
      resetPasswordTokenHash: hashToken(token),
      resetPasswordExpires: { $gt: new Date() }
    }).select('+resetPasswordTokenHash +resetPasswordExpires +sessionVersion');
    if (!user) return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });

    user.passwordHash = await bcrypt.hash(password, 12);
    user.sessionVersion = (user.sessionVersion || 0) + 1;
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.json({ message: 'Password updated. You can now sign in with your new password.' });
  } catch (error) { next(error); }
});

// Session discovery is a normal public check: an anonymous visitor is not an API error.
router.get('/me', async (req, res, next) => {
  try {
    const token = req.cookies?.mindmetric_token;
    if (!token) return res.json({ user: null, authenticated: false });

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (_) {
      return res.json({ user: null, authenticated: false });
    }

    const user = await User.findById(payload.sub).select('_id name email +sessionVersion');
    if (!user || (payload.ver || 0) !== (user.sessionVersion || 0)) {
      return res.json({ user: null, authenticated: false });
    }
    return res.json({ user: publicUser(user), authenticated: true });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const token = req.cookies?.mindmetric_token;
    if (token) {
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        await User.updateOne({ _id: payload.sub }, { $inc: { sessionVersion: 1 } });
      } catch (_) { /* An expired/invalid token is already unusable. */ }
    }
  } catch (error) { return next(error); }
  const options = cookieOptions();
  delete options.maxAge;
  res.clearCookie('mindmetric_token', options);
  res.clearCookie('mindmetric_csrf', { httpOnly: false, secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SAME_SITE === 'none', sameSite: process.env.COOKIE_SAME_SITE || 'lax', path: '/api' });
  res.status(204).end();
});

module.exports = router;
