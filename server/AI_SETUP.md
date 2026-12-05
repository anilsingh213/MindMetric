# MindMetric AI Wellness setup

The AI wellness endpoints are authenticated and require an explicit `aiConsent: true` on each request. The frontend asks for consent before sending an AI request. Journal summaries and weekly reflections use only the signed-in user's recent records. The chat feature sends saved context only when the user separately enables the context checkbox.

## Configure the provider on Render

In the Render dashboard, open the MindMetric API web service and add these environment variables:

- `AI_API_KEY`: a private API key for an OpenAI-compatible Chat Completions provider.
- `AI_API_URL`: full Chat Completions endpoint. Defaults to `https://api.openai.com/v1/chat/completions`.
- `AI_MODEL`: model name supported by that endpoint. Defaults to `gpt-4o-mini`.

Do not commit a real key, put it in frontend JavaScript, or share it in chat. Restart/redeploy the Render service after changing environment variables.

If `AI_API_KEY` is not configured, the endpoints return clearly labelled guided fallback reflections. The app must not describe those fallback responses as generative AI.

## Endpoints

- `POST /api/assistant/chat` — body: `{ "message": "...", "aiConsent": true, "includeContext": false }`
- `POST /api/assistant/journal-summary` — body: `{ "aiConsent": true }`
- `POST /api/assistant/weekly-reflection` — body: `{ "aiConsent": true }`
- `POST /api/assistant/recommendations` — body: `{ "aiConsent": true }`

All routes require the existing authenticated session cookie and CSRF token. Requests are rate-limited. Journal content is not written to application logs. Provider calls have a timeout and output is validated before it is returned.

## Safety and privacy

MindMetric provides general wellness support, not diagnosis, treatment, therapy, or emergency monitoring. Crisis language is routed to a fixed support response; the model is not asked to handle an emergency. AI output is limited to plain text and rejected if it contains markup, exceeds the length limit, or matches restricted diagnostic/medication language. These safeguards reduce risk but cannot guarantee perfect detection.

Journal and check-in content is sensitive. Users should avoid including identifying details. Only send the minimum recent context needed for the requested feature. The AI provider may process submitted content under its own terms and retention policies; review the provider's privacy terms before enabling the feature for production users.
