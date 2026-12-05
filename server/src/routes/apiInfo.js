const express = require('express');

const router = express.Router();

const endpoints = [
  { module: 'Authentication', basePath: '/api/auth', access: 'Public / session-aware', routes: [
    ['POST', '/api/auth/register', 'Create an account'],
    ['POST', '/api/auth/login', 'Sign in'],
    ['GET', '/api/auth/me', 'Check the current session'],
    ['POST', '/api/auth/logout', 'Sign out'],
    ['POST', '/api/auth/forgot-password', 'Request a password reset'],
    ['POST', '/api/auth/reset-password', 'Complete a password reset']
  ]},
  { module: 'Dashboard', basePath: '/api/dashboard', access: 'Authenticated', routes: [
    ['GET', '/api/dashboard', 'Load dashboard summary and weekly check-in trend']
  ]},
  { module: 'Stress assessments', basePath: '/api/assessments', access: 'Authenticated', routes: [
    ['GET', '/api/assessments', 'List the signed-in user’s assessments'],
    ['POST', '/api/assessments', 'Create a stress assessment'],
    ['DELETE', '/api/assessments/{id}', 'Delete an assessment']
  ]},
  { module: 'Mood, sleep and lifestyle', basePath: 'Dedicated aliases', access: 'Authenticated', routes: [
    ['GET/POST', '/api/mood', 'Use the shared assessment resource for mood check-ins'],
    ['GET/POST', '/api/sleep', 'Use the shared assessment resource for sleep-related check-ins'],
    ['GET/POST', '/api/lifestyle', 'Use the shared assessment resource for lifestyle check-ins']
  ]},
  { module: 'Insights and progress', basePath: '/api/insights', access: 'Authenticated', routes: [
    ['GET', '/api/insights/analytics?range=7|30|90', 'Load period comparisons, stress/mood trends, sleep insights and personalized plans'],
    ['GET', '/api/insights/weekly', 'Load weekly insights and correlations'],
    ['GET', '/api/progress/weekly', 'Load the weekly progress/insights resource'],
    ['GET', '/api/behavior/summary', 'Load 30-day app activity summary'],
    ['POST', '/api/behavior/event', 'Record an in-app activity event']
  ]},
  { module: 'Journal', basePath: '/api/journal', access: 'Authenticated', routes: [
    ['GET', '/api/journal', 'List journal entries'],
    ['POST', '/api/journal', 'Create a journal entry'],
    ['DELETE', '/api/journal/{id}', 'Delete a journal entry']
  ]},
  { module: 'Relaxation toolkit', basePath: '/api/relaxation', access: 'Authenticated', routes: [
    ['GET', '/api/relaxation', 'Load favorites and relaxation sessions'],
    ['POST', '/api/relaxation/session', 'Save a completed relaxation session'],
    ['DELETE', '/api/relaxation/session/{id}', 'Delete a relaxation session'],
    ['PUT', '/api/relaxation/favorites', 'Update favorite activities']
  ]},
  { module: 'Game Zone', basePath: '/api/games', access: 'Authenticated', routes: [
    ['GET', '/api/games', 'List saved game sessions'],
    ['POST', '/api/games/session', 'Save a game session'],
    ['DELETE', '/api/games/session/{id}', 'Delete a game session']
  ]},
  { module: 'AI wellness assistant', basePath: '/api/assistant', access: 'Authenticated · explicit per-request consent', routes: [
    ['POST', '/api/assistant/chat', 'Send a wellness message with optional personal context'],
    ['POST', '/api/assistant/journal-summary', 'Summarize recent private journal entries'],
    ['POST', '/api/assistant/weekly-reflection', 'Generate a weekly wellness reflection'],
    ['POST', '/api/assistant/recommendations', 'Generate personalized wellness suggestions']
  ]},
  { module: 'Profile and settings', basePath: 'Account resources', access: 'Authenticated', routes: [
    ['GET', '/api/profile', 'Load profile'],
    ['PUT', '/api/profile', 'Update profile'],
    ['DELETE', '/api/profile/data', 'Delete wellness history'],
    ['DELETE', '/api/profile/account', 'Delete the account'],
    ['GET', '/api/settings', 'Load account settings context']
  ]}
];

router.get('/', (req, res) => {
  res.json({
    name: 'MindMetric REST API',
    version: '1.0.0',
    status: 'ok',
    documentation: '/api/openapi.json',
    health: '/api/health',
    authentication: 'Private routes use the HttpOnly mindmetric_token cookie.',
    endpoints
  });
});

router.get('/openapi.json', (req, res) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'MindMetric REST API',
      version: '1.0.0',
      description: 'REST API for MindMetric accounts, wellness check-ins, insights, journaling, relaxation and game history.'
    },
    servers: [{ url: '/' }],
    tags: endpoints.map(group => ({ name: group.module })),
    components: {
      securitySchemes: {
        sessionCookie: { type: 'apiKey', in: 'cookie', name: 'mindmetric_token' }
      }
    },
    paths: {
      '/api/health': { get: { tags: ['System'], summary: 'API health check', responses: { '200': { description: 'API is healthy' } } } },
      '/api': { get: { tags: ['System'], summary: 'Discover available API modules', responses: { '200': { description: 'API endpoint catalogue' } } } },
      '/api/auth/register': { post: { tags: ['Authentication'], summary: 'Register an account', responses: { '201': { description: 'Account created' }, '400': { description: 'Invalid input' }, '409': { description: 'Account already exists' } } } },
      '/api/auth/login': { post: { tags: ['Authentication'], summary: 'Create a session', responses: { '200': { description: 'Signed in' }, '401': { description: 'Invalid credentials' } } } },
      '/api/auth/me': { get: { tags: ['Authentication'], summary: 'Inspect current session', responses: { '200': { description: 'Session status' } } } },
      '/api/dashboard': { get: { tags: ['Dashboard'], summary: 'Get dashboard summary', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Dashboard data' }, '401': { description: 'Authentication required' } } } },
      '/api/assessments': {
        get: { tags: ['Stress assessments'], summary: 'List assessments', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Assessment list' } } },
        post: { tags: ['Stress assessments'], summary: 'Create assessment', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Assessment created' }, '400': { description: 'Invalid input' } } }
      },
      '/api/mood': { get: { tags: ['Mood, sleep and lifestyle'], summary: 'List mood check-ins', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Assessment list' } } }, post: { tags: ['Mood, sleep and lifestyle'], summary: 'Create mood check-in', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Check-in created' } } } },
      '/api/sleep': { get: { tags: ['Mood, sleep and lifestyle'], summary: 'List sleep-related check-ins', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Assessment list' } } }, post: { tags: ['Mood, sleep and lifestyle'], summary: 'Create sleep-related check-in', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Check-in created' } } } },
      '/api/lifestyle': { get: { tags: ['Mood, sleep and lifestyle'], summary: 'List lifestyle check-ins', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Assessment list' } } }, post: { tags: ['Mood, sleep and lifestyle'], summary: 'Create lifestyle check-in', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Check-in created' } } } },
      '/api/insights/weekly': { get: { tags: ['Insights and progress'], summary: 'Get weekly insights', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Weekly insights' } } } },
      '/api/progress/weekly': { get: { tags: ['Insights and progress'], summary: 'Get weekly progress', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Weekly progress' } } } },
      '/api/journal': {
        get: { tags: ['Journal'], summary: 'List journal entries', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Journal entries' } } },
        post: { tags: ['Journal'], summary: 'Create journal entry', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Journal entry created' }, '400': { description: 'Invalid input' } } }
      },
      '/api/relaxation': { get: { tags: ['Relaxation toolkit'], summary: 'Get relaxation favorites and sessions', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Relaxation data' } } } },
      '/api/games': { get: { tags: ['Game Zone'], summary: 'List game sessions', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Game sessions' } } } },
      '/api/assistant/chat': { post: { tags: ['AI wellness assistant'], summary: 'Send a consented wellness message', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Validated wellness response' }, '400': { description: 'Consent or message validation failed' }, '401': { description: 'Authentication required' } } } },
      '/api/assistant/journal-summary': { post: { tags: ['AI wellness assistant'], summary: 'Summarize the user’s recent journal entries', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Journal summary' } } } },
      '/api/assistant/weekly-reflection': { post: { tags: ['AI wellness assistant'], summary: 'Create a weekly reflection from the user’s records', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Weekly reflection' } } } },
      '/api/assistant/recommendations': { post: { tags: ['AI wellness assistant'], summary: 'Create personalized wellness suggestions', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Wellness suggestions' } } } },
      '/api/profile': {
        get: { tags: ['Profile and settings'], summary: 'Get profile', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Profile data' } } },
        put: { tags: ['Profile and settings'], summary: 'Update profile', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Profile updated' }, '400': { description: 'Invalid input' } } }
      },
      '/api/settings': { get: { tags: ['Profile and settings'], summary: 'Get account settings context', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Settings context' } } } }
    }
  });
});

module.exports = router;
