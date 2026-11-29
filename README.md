# MindMetric

A mobile-first stress-awareness and self-reflection experience. MindMetric helps people pause, check in with how they feel, explore personal patterns, and try small wellness exercises.

## Live preview

Enable **GitHub Pages** in the repository settings (Deploy from branch: `main`, folder: `/ (root)`) to publish the static app.

## Features

- Responsive dashboard with a mobile bottom-navigation pattern and desktop sidebar
- Mood check-in with an illustrative reflection score
- Weekly pattern overview and personal insights screen
- Guided two-minute breathing pause
- Private-feeling journal interface (session-only in this prototype)
- Account registration and login with strong password rules\n- Password reset by short-lived, single-use email link (requires Resend configuration)\n- Guest mode for trying the experience without creating an account; guest activity is session-only\n- Accessible labels, visible focus states, keyboard-friendly controls, and reduced-motion support
- No framework or build step required

## Run locally

Open `index.html` in a browser, or serve the folder with any static web server:

```bash
python -m http.server 5500
```

Then visit http://localhost:5500.

## UX principles

The interface is designed around:
- **Clarity and hierarchy:** one primary action, clear page structure, concise copy
- **Recognition over recall:** familiar navigation, visible labels, predictable controls
- **User control:** skippable check-ins, easy dismissal, no forced streaks
- **Error prevention and feedback:** disabled save until a mood is selected and clear success messages
- **Progressive disclosure:** core actions first; deeper insights and tools on separate screens
- **Accessibility:** semantic landmarks, accessible names, focus visibility, reduced-motion preferences, responsive layouts
- **Privacy by default:** no account, analytics, or server submission in this prototype

## Important wellbeing note

MindMetric is a self-reflection and general-wellness prototype. It is **not** a medical device, clinical assessment, or diagnostic service. The mood-to-score mapping is illustrative only and must not be interpreted as a validated stress measurement. Weekly chart values are sample data until real, consented data collection is implemented.

The journal currently clears after saving and does not persist to a server or database. Do not enter sensitive personal information into this prototype.

## Next engineering steps

1. Add secure authentication and a consent-first data model.
2. Persist mood check-ins and journal entries with explicit user controls.
3. Replace illustrative scores with a transparent, evidence-reviewed assessment model.
4. Add export and permanent deletion controls.
5. Test with users and audit WCAG 2.2 AA contrast, keyboard access, and screen-reader behavior.
6. Add professional-support and region-appropriate crisis pathways before any public wellbeing launch.


## Backend API (Node.js + Express + MongoDB)

The backend starter lives in `server/`. It includes account registration/login, HttpOnly JWT sessions, user-owned mood check-ins, journal entries, weekly insights, request validation, rate limits, and security headers.

To run it locally:

```bash
cd server
npm install
# Copy .env.example to .env and configure MongoDB + JWT_SECRET
npm run dev
```

See [server/README.md](server/README.md) for environment setup and API documentation. The frontend now includes registration, login, password reset and guest entry. Set `window.MINDMETRIC_API_URL` to your deployed API origin (it defaults to `http://localhost:5000` for local development). Account authentication requires the API and MongoDB to be running; password reset email additionally requires Resend configuration. Guest activity remains local to the current browser session. Do not deploy with placeholder secrets or sample stress values as clinical measurements.
