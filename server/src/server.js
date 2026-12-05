require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');

const authRoutes = require('./routes/auth');
const checkInRoutes = require('./routes/checkins');
const journalRoutes = require('./routes/journal');
const insightRoutes = require('./routes/insights');
const profileRoutes = require('./routes/profile');
const relaxationRoutes = require('./routes/relaxation');
const behaviorRoutes = require('./routes/behavior');
const gameRoutes = require('./routes/games');
const dashboardRoutes = require('./routes/dashboard');
const settingsRoutes = require('./routes/settings');
const assistantRoutes = require('./routes/assistant');
const apiInfoRoutes = require('./routes/apiInfo');
const { csrfProtection } = require('./middleware/csrf');

const app = express();
const port = process.env.PORT || 5000;
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5500')
  .split(',').map(value => value.trim()).filter(Boolean);

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', csrfProtection);

app.get('/api/health', (req, res) => res.json({
  status: 'ok',
  service: 'MindMetric API',
  timestamp: new Date().toISOString()
}));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false
}));
app.use('/api/auth', authRoutes);
app.use('/api/checkins', checkInRoutes);
// Domain-friendly aliases keep the same validated assessment schema and user-owned records.
app.use('/api/assessments', checkInRoutes);
app.use('/api/mood', checkInRoutes);
app.use('/api/sleep', checkInRoutes);
app.use('/api/lifestyle', checkInRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/insights', insightRoutes);
app.use('/api/progress', insightRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/relaxation', relaxationRoutes);
app.use('/api/behavior', behaviorRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api', apiInfoRoutes);

app.use((req, res) => res.status(404).json({
  success: false,
  error: { code: 'ROUTE_NOT_FOUND', message: 'Route not found.' },
  message: 'Route not found.'
}));

app.use((error, req, res, next) => {
  const send = (status, code, message) => res.status(status).json({
    success: false,
    error: { code, message },
    message
  });
  if (error.message === 'Origin is not allowed by CORS.') {
    return send(403, 'ORIGIN_NOT_ALLOWED', 'This website is not allowed to access the API.');
  }
  if (error.type === 'entity.parse.failed') return send(400, 'INVALID_JSON', 'Invalid JSON request body.');
  if (error.type === 'entity.too.large') return send(413, 'REQUEST_TOO_LARGE', 'Request body is too large.');
  if (error.name === 'CastError') return send(400, 'INVALID_RESOURCE_ID', 'Invalid resource identifier.');
  if (error.name === 'ValidationError') return send(400, 'VALIDATION_ERROR', 'Please check the submitted information.');
  if (error.code === 11000) return send(409, 'RESOURCE_CONFLICT', 'A record with this information already exists.');
  // Log only request metadata; never serialize request bodies, cookies or database errors.
  console.error('Unhandled API error:', error.name || 'Error', req.method, req.originalUrl);
  return send(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
});

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
  }
  await connectDB();
  app.listen(port, () => console.log(`MindMetric API listening on port ${port}`));
}

if (require.main === module) {
  start().catch(error => {
    console.error('API startup failed:', error.message);
    process.exit(1);
  });
}

module.exports = app;
