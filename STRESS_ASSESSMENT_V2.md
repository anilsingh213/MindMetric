# MindMetric 2.0 — Multi-dimensional Stress Assessment

## Scope and safety

This feature is a self-reflection and general-wellness experience. It does not diagnose a mental-health condition, objectively measure a person's stress, or replace professional care.

Questionnaire scores and self-reported indicators are stored and presented separately. There is no combined multi-dimensional stress score.

## Questionnaire

- The existing four-item Perceived Stress Scale (PSS-4) is retained in the new guided flow.
- The four responses are scored 0–4. Items 2 and 3 are reverse-scored. Total range: 0–16.
- No universal clinical cut-offs are displayed.
- PSS-10 scoring logic is covered by unit tests, but the instrument is disabled in the API and UI until the applicable use permission is confirmed. No PSS-10 item text is reproduced in this project.
- Before commercial launch, confirm the applicable permission for every reproduced questionnaire, including the retained PSS-4.

## Dimensions collected

1. Psychological questionnaire responses (optional PSS-4).
2. Emotional states, optional intensity and frequency, and an optional daily-pressure rating.
3. Physical experiences with optional intensity and frequency.
4. Sleep and lifestyle: sleep duration/quality, energy, activity, screen time, academic pressure, workload and social interaction.
5. Stress triggers and an optional personal description.
6. Cognitive patterns.
7. Optional personal reflection.

Unanswered fields remain null or absent. They are not interpreted as zero, normal, or symptom-free.

## API

All routes are authenticated and use the existing StressAssessment model / checkins collection.

- POST /api/checkins/multidimensional — save version 2 assessment. Requires an Idempotency-Key header.
- GET /api/checkins/multidimensional/history?limit=30 — retrieve the user's version 2 assessments.
- GET /api/checkins/multidimensional/summary?range=7|30|90 — recurring triggers, emotions, physical experiences and same-instrument questionnaire trends.
- POST /api/assistant/assessment-text-analysis — optional language reflection. Requires aiConsent: true, the assessment ID and the text. The record must belong to the authenticated user.

Version 2 records are intentionally excluded from legacy check-in and legacy dashboard queries so older UI components do not misinterpret records without legacy mood/score fields. Existing records are not migrated or overwritten. The existing delete and account-data deletion mechanisms continue to operate on the same collection.

## Data model

New records carry assessmentVersion: 2, a unique per-user idempotency key, structured multidimensional data and an explainable assessmentSummary. Existing records continue to use their prior fields and are treated as legacy records.

## AI and privacy

Text analysis is optional and is invoked only after an explicit consent checkbox. Only the supplied reflection is sent to the configured AI service. The generated summary is stored with the assessment. If no provider is configured or it fails, the UI labels the result as a guided fallback rather than generative AI.

Text analysis can describe tentative language patterns, possible emotional wording and concerns. It cannot establish a person's actual stress level, diagnose, or infer a medical condition. Avoid entering identifying details.

## Tests

server/test/multiDimensionalAssessment.test.js covers PSS reverse scoring, PSS-10 scoring and permission gating, missing values, fractional sleep duration, input validation and transparent summary suggestions.

## Remaining pre-launch verification

- Confirm instrument permissions before enabling any additional questionnaire.
- Test authenticated assessment save/history/delete and AI consent with a live test account and MongoDB.
- Verify AI-provider behavior with the production provider configuration.
- Perform a manual screen-reader and keyboard review of every assessment step.
- Review retention, export and deletion behavior for the new nested fields.
- Run load and security testing before scaling.
