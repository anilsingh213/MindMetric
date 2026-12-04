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
const apiInfoRoutes = require('./routes/apiInfo');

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
app.use('/api', apiInfoRoutes);

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));

app.use((error, req, res, next) => {
  if (error.message === 'Origin is not allowed by CORS.') {
    return res.status(403).json({ message: 'This website is not allowed to access the API.' });
  }
  if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON request body.' });
  if (error.name === 'CastError') return res.status(400).json({ message: 'Invalid resource identifier.' });
  console.error(error);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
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
