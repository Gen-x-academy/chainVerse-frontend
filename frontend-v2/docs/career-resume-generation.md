# Career resume generation (frontend-v2)

This frontend slice implements **CAREER-069** at `/career/resumes`.

## API

The UI uses typed career API calls:

- `GET /career/me` for the current actor and roles.
- `GET /career/resume-profile-data` for verified source data.
- `GET /career/resumes` for generated resumes and versions.
- `POST /career/resumes` to generate a resume.
- `POST /career/resumes/{id}/versions` to save a new version.
- `POST /career/resumes/{id}/export` to prepare a file export.

Mutation requests use an idempotency key. Version and export requests send the
resume version as `If-Match`; a 409 or 412 response renders the conflict state.

## Authorization and privacy

Only `student` and `alumni` actors can open the workflow. Records from another
tenant are filtered from the UI, while the server remains the authority.
Only verified profile source items are returned by the profile-data endpoint.
Resume content is not logged or emitted to analytics.

## Accessibility and states

The workflow uses native labelled controls, fieldsets, keyboard-operable
buttons, live status announcements, and an accessible resume preview.
It renders loading, empty, error, conflict, offline, denied, and success states.
The layout adapts from stacked mobile controls to a two-column desktop
generator and preview.

## Rollout and rollback

The route is self-contained under `/career/resumes`. Roll back by reverting the
change; no browser persistence is used. The API contract must be available
before rollout.
