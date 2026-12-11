# Personal Habit Tracker API

The habit tracker is an account-only personal wellness feature. Guest mode must not send private habit data to the API.

## Authentication and privacy
All routes are mounted at `/api/habits` and require the existing authenticated session and CSRF protection. Every read, update, completion and delete is scoped to `req.user._id`. Habit records are not shared with organization workspaces or managers.

## Endpoints

- `GET /api/habits` — list up to 50 active habits, newest first. Returns streak and today's completion state.
- `POST /api/habits` — create a habit.
- `POST /api/habits/:id/complete` — record a completion for today or a supplied `YYYY-MM-DD` date. Repeating the same completion is idempotent.
- `PATCH /api/habits/:id` — update name, category, frequency, weekly target, color or archived state.
- `DELETE /api/habits/:id` — permanently delete a habit and its completion log.

## Create payload

```json
{
  "name": "Take a mindful break",
  "category": "mindfulness",
  "frequency": "daily",
  "targetPerWeek": 7,
  "color": "#7c3aed"
}
```

Categories: `mindfulness`, `movement`, `sleep`, `hydration`, `social`, `learning`, `other`.

Frequencies: `daily`, `weekdays`, `weekly`.

## Data rules
- Habit names are 2–60 characters.
- Completion notes are optional and limited to 240 characters.
- Weekly targets are integers from 1 to 7.
- Date keys use UTC calendar dates.
- A completion can be recorded at most once per habit per date.
- Streaks are descriptive engagement metrics, not health outcomes or clinical measures.

## Frontend integration contract
Use `window.MindMetricAPI.get('/api/habits')`, `post('/api/habits', payload)`, `post('/api/habits/:id/complete', { date })`, `put('/api/habits/:id', payload)` (or a PATCH request via `request`), and `delete('/api/habits/:id')`. Show an explicit sign-in requirement for account-only persistence. Do not silently store account data in local storage when the API is unavailable.
