# MindMetric API

Node.js + Express + MongoDB REST API for MindMetric.

## Requirements

- Node.js 20+
- MongoDB local instance or MongoDB Atlas database

## Setup

```bash
cd server
npm install
```

Copy `.env.example` to `.env`, then set:
- `MONGODB_URI`: your MongoDB connection string
- `JWT_SECRET`: a unique random secret (at least 32 characters)
- `CLIENT_ORIGIN`: exact frontend origin; comma-separate multiple origins if needed

Start the API:

```bash
npm run dev
```

Health check: `GET http://localhost:5000/api/health`

## API

All request and response bodies use JSON. Authenticated endpoints use an HttpOnly session cookie named `mindmetric_token`; send requests with credentials enabled.

| Method | Endpoint | Auth | Purpose |
|---|---|---:|---|
| GET | `/api/health` | No | API status |
| POST | `/api/auth/register` | No | Create account |
| POST | `/api/auth/login` | No | Sign in |
| GET | `/api/auth/me` | Yes | Current account |
| POST | `/api/auth/logout` | No | Clear session |
| POST | `/api/checkins` | Yes | Save mood check-in |
| GET | `/api/checkins?limit=30` | Yes | List own check-ins |
| DELETE | `/api/checkins/:id` | Yes | Delete own check-in |
| POST | `/api/journal` | Yes | Save journal entry |
| GET | `/api/journal?limit=20` | Yes | List own journal entries |
| DELETE | `/api/journal/:id` | Yes | Delete own journal entry |
| GET | `/api/insights/weekly` | Yes | Last-seven-day summary |

### Example requests

Register:

```json
{ "name": "Anil", "email": "anil@example.com", "password": "use-a-strong-password" }
```

Create a check-in:

```json
{ "mood": "okay", "note": "A busy day with several deadlines." }
```

Create a journal entry:

```json
{ "prompt": "What is on your mind?", "body": "I want to reflect on today..." }
```

Frontend fetch example:

```js
const response = await fetch('http://localhost:5000/api/auth/me', {
  credentials: 'include'
});
const data = await response.json();
```

## Security and privacy notes

- Passwords are hashed with bcrypt; plaintext passwords are never stored.
- JWT sessions are stored in HttpOnly cookies.
- CORS uses an explicit origin allowlist and credentials.
- Helmet security headers, JSON size limit, and API/auth rate limits are enabled.
- Every personal-data query is scoped to the authenticated user.
- Use HTTPS in production. If frontend and API are cross-site, set `COOKIE_SAME_SITE=none` and deploy both over HTTPS.
- Do not commit `.env` or expose database credentials/JWT secrets.
- Add CSRF protection before deploying cookie-authenticated write operations publicly; keep the frontend and API on a trusted same-site origin where possible.

## Wellbeing disclaimer

Mood-to-score mapping is a simple reflective prompt, not a validated stress scale or clinical assessment. Do not use this API to diagnose, triage, or make medical decisions. The weekly average is descriptive only.
