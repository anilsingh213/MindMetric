# MindMetric API

Node.js 20+, Express 4 and MongoDB/Mongoose API for MindMetric.

## Setup

From this directory:

```bash
npm install
```

Copy `.env.example` to `.env`. Set:
- `MONGODB_URI`: your MongoDB Atlas connection string (or local MongoDB URI). Replace the username, password and cluster-host placeholders in the Atlas URI privately.
- `JWT_SECRET`: a unique random value of at least 32 characters.
- `CLIENT_ORIGIN`: the exact origin serving the frontend; comma-separate origins only when needed.

Do not commit `.env`. It is excluded by `.gitignore`.

Start and check:

```bash
npm run dev
npm run check
```

Health check: `GET http://localhost:5000/api/health`. A successful health response only proves the API process is responding; successful startup also requires a working MongoDB connection and a valid JWT secret.

## API

All bodies use JSON. Authenticated endpoints use the HttpOnly `mindmetric_token` cookie; browser requests must include `credentials: 'include'`.

| Method | Endpoint | Auth | Purpose |
|---|---|---:|---|
| GET | `/api/health` | No | API status |
| POST | `/api/auth/register` | No | Create account |
| POST | `/api/auth/login` | No | Sign in |
| POST | `/api/auth/forgot-password` | No | Email a one-time password reset link |
| POST | `/api/auth/reset-password` | No | Set a new password using the emailed token |
| GET | `/api/auth/me` | Yes | Current account |
| POST | `/api/auth/logout` | No | Clear session |
| POST | `/api/checkins` | Yes | Save a stress assessment (legacy route retained) |
| GET | `/api/checkins?limit=30` | Yes | List the signed-in user's assessments |
| DELETE | `/api/checkins/:id` | Yes | Delete own assessment |
| POST | `/api/journal` | Yes | Save journal entry |
| GET | `/api/journal?limit=20` | Yes | List own journal entries |
| DELETE | `/api/journal/:id` | Yes | Delete own journal entry |
| GET | `/api/insights/weekly` | Yes | Last-seven-day summary |

### Create a full assessment

```json
{
  "mood": "okay",
  "sleepQuality": 3,
  "workloadLevel": 4,
  "energyLevel": 2,
  "tensionLevel": 3,
  "mainStressor": "work-study",
  "note": "A busy day with several deadlines."
}
```

Ratings are integers from 1 to 5 and use the same field values as the MindMetric check-in screen. For backward compatibility, omitted rating fields default to 3, and the existing `/api/checkins` route and `checkIn` response property remain available.

Register:

```json
{ "name": "Example User", "email": "user@example.com", "password": "use-a-strong-password" }
```

Create a journal entry:

```json
{ "prompt": "What is on your mind?", "body": "I want to reflect on today..." }
```

## Data ownership and security

- Passwords are bcrypt-hashed; plaintext passwords are never stored or returned.
- Email addresses are normalized to lowercase and uniquely indexed.
- Sessions use signed JWTs in HttpOnly cookies.
- CORS uses an explicit origin allowlist with credentials.
- Helmet, JSON size limits, and API/auth rate limits are enabled.
- Every assessment, insight and journal query is scoped to the authenticated user's ID. Users cannot read or delete another user's records by changing an ID.
- Use HTTPS in production. For cross-site frontend/API hosting, configure `COOKIE_SAME_SITE=none` and HTTPS on both origins; add CSRF protection before exposing cookie-authenticated write operations publicly.
- Never commit `.env` or expose database credentials/JWT secrets.

## Important note

The reflection score is a simple self-reflection indicator, not a validated stress scale, diagnosis, triage tool or medical assessment. It must not be used for medical decisions.
