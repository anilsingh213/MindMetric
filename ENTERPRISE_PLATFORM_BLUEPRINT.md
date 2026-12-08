# MindMetric Enterprise Platform — Product & Delivery Blueprint

## Product direction
Evolve MindMetric from a personal stress-reflection website into a privacy-first, modular mental-wellness platform with an individual experience and an optional organization workspace. The platform must remain useful without AI and must never present wellness reflections as medical diagnosis.

## Existing capabilities to preserve
- Account creation, sign-in, password recovery, guest access, profile and settings.
- Personal dashboard, mood check-ins, sleep/lifestyle tracking and history.
- MindMetric 2.0 seven-step multi-dimensional self-reflection assessment.
- PSS-4 reflection (confirm applicable reproduction/use permission before commercial use); PSS-10 remains disabled until permission is established.
- Insights, journal, assistant, relaxation exercises, breathing, meditation, sound tools, goals, reminders, reports and game zone.
- Existing Render API, MongoDB Atlas persistence and GitHub Pages frontend.
- Fixed desktop sidebar with only the main content scrolling; preserve existing mobile navigation and responsive behavior.
- Logout remains exclusively in Profile > Account & Session.

## Enterprise capability map

### 1. Personal wellness workspace
- Personal home dashboard with configurable widgets and daily check-in.
- Mood, energy, sleep, activity, habits, hydration and social-connection tracking.
- Assessment library with permission-reviewed instruments and versioned scoring.
- Journaling with private-by-default entries, export and deletion.
- Personalized self-care plans, goals, streaks, milestones and gentle reminders.
- Relaxation library: guided breathing, mindfulness, grounding, progressive muscle relaxation, stretching, sleep wind-down, focus sessions and soundscapes.
- Game Zone with accessible controls, session history and reduced-motion options.
- Personal reports with date filters, trend explanations and downloadable PDF/CSV.
- Multilingual-ready content architecture, beginning with English and Hindi/Hinglish.
- PWA installability, offline-safe drafts and background sync with conflict handling.

### 2. AI wellness companion (optional and consent-based)
- Reflection summarization, supportive journaling prompts and resource discovery.
- User-controlled memory and personalization settings.
- Clear AI-generated labels, citations/grounding where external facts are used, and deterministic fallback when AI is unavailable.
- Separate consent for each sensitive-data use; no model training on private wellness data.
- No diagnosis, treatment plans, risk prediction or claims of clinical accuracy.
- Crisis language handling that prioritizes immediate human support and region-appropriate resources.

### 3. Insights and analytics
- Dimension-specific trends, comparison periods and missing-data transparency.
- Sleep, activity, workload and mood associations described as correlations, not causation.
- Trigger/emotion pattern summaries with minimum-data thresholds.
- Explainable recommendation cards and user feedback on usefulness.
- Data-quality indicators, provenance, assessment versioning and exportable reports.
- No composite score unless its methodology is validated, documented and clearly explained.

### 4. Organization / enterprise workspace (separate tenant boundary)
- Organization onboarding, tenant administration and verified domain invitation.
- Role-based access: employee, manager, wellbeing champion, HR analyst, organization admin and platform support.
- SSO (OIDC/SAML), SCIM provisioning, MFA policy and session management.
- Organization wellness campaigns, pulse surveys, optional challenges, events and learning journeys.
- Manager enablement toolkit and resource directory; managers never see individual employee assessments or journals.
- Aggregated analytics only, with configurable minimum cohort size and suppression of small groups.
- Department/site/time-period filters that cannot re-identify individuals.
- Organization-level content management, branding, localization and policy controls.
- CSV import/export, scheduled aggregate reports and audit history.
- HRIS, Slack and Microsoft Teams integrations through explicit scopes and admin approval.
- Webhooks, API keys with rotation, rate limits and integration audit logs.
- SLA/uptime reporting, tenant usage metrics, support workflows and configurable retention.

### 5. Security, privacy and governance
- Tenant isolation enforced in every database query and background job.
- Least-privilege RBAC, object-level authorization and secure admin impersonation controls.
- Encryption in transit and at rest; managed secrets; key rotation.
- Audit events for access, exports, consent changes, admin actions and deletion.
- Data minimization, purpose limitation, consent withdrawal and retention schedules.
- Account export, correction and deletion workflows with verifiable completion.
- Threat modelling, dependency scanning, SAST/DAST, penetration testing and incident response playbooks.
- Privacy review against applicable Indian DPDP requirements and any additional target-market obligations; do not claim certification or compliance without independent validation.
- Accessibility target WCAG 2.2 AA, keyboard and screen-reader testing, reduced motion and color-contrast validation.

## Delivery phases

### Phase A — Design system and navigation foundation
- Adopt Font Awesome 6.7.2 consistently, with accessible labels and decorative icons hidden from assistive technology.
- Establish reusable icon, button, card, form, empty-state, toast, modal and data-table patterns.
- Audit all existing routes, controls and mobile/desktop navigation for dead ends.
- Add a feature registry and capability documentation so every menu item maps to a real workflow.
- Preserve current visual identity and scrolling constraints.

### Phase B — Personal product completeness
- Close functional gaps in profile/settings, notification preferences, reminders, goals, journal, history, export and deletion.
- Add robust loading, empty, error, offline and retry states.
- Add PWA manifest/service worker and safe offline draft sync.
- Add localization framework and accessibility regression tests.

### Phase C — Insights and AI governance
- Improve explainability and data-quality handling.
- Add opt-in AI companion workflows with explicit data scopes and deletion.
- Add user-facing AI settings, usage transparency and fallback behavior.

### Phase D — Enterprise foundation
- Introduce tenant, organization membership, invitation and role models.
- Enforce tenant scoping and authorization tests before adding organization dashboards.
- Add organization campaigns, anonymous pulse surveys and cohort-safe aggregated reporting.
- Implement SSO/SCIM and audit logging only after identity and tenant boundaries are validated.

### Phase E — Integrations and operations
- Add HRIS/collaboration integrations, webhooks and scoped API access.
- Add monitoring, backup/restore drills, load testing, incident response and service-level reporting.
- Complete independent security, privacy, accessibility and operational reviews.

## Definition of done for every feature
1. Real persisted workflow (or an explicit local-only label); no decorative dead buttons.
2. Server-side authorization and validation for protected data.
3. Loading, success, empty, error and retry states.
4. Mobile, keyboard, screen-reader and reduced-motion behavior.
5. Unit/integration/E2E coverage and CI pass.
6. Privacy, retention, export and deletion behavior documented.
7. No unsupported medical, predictive, compliance or certification claims.

## Current status
This document is the product blueprint. The initial implementation commit adds Font Awesome to the existing frontend. The enterprise modules above are roadmap scope, not claims that they are already implemented. Implementation should proceed in small, testable pull requests rather than replacing the existing app with a large unverified rewrite.
