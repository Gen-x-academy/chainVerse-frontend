# Career credential export (frontend-v2)

This frontend slice implements **CAREER-065** at `/career/credential-export`.

## API

The workflow uses typed API calls:

- `GET /career/me` for the current actor and roles.
- `GET /career/credentials` for portable credential candidates.
- `GET /career/credential-exports` for generated packages.
- `POST /career/credential-exports` to create a package.
- `POST /career/credential-exports/{id}/deliver` to prepare download or email delivery.

Mutations use an idempotency key. Delivery sends the package version in
`If-Match`; a 409 or 412 response renders the conflict state.

## Package and privacy

The package preview displays issuer metadata, integrity proof, status
references, and selected credential details. The server remains authoritative
for package generation and delivery. Credential payloads are not logged or
emitted to analytics.

Only `student` and `alumni` actors can open the workflow. Records from another
tenant are filtered from the UI, and the server must enforce tenant and
authorization boundaries.

## Accessibility and states

The workflow uses native labelled controls, fieldsets, keyboard-operable
buttons, live status announcements, and an accessible package preview.
It renders loading, empty, error, conflict, offline, denied, and success states.
The layout adapts from stacked mobile controls to a two-column desktop
generator and preview.

## Rollout and rollback

The route is self-contained under `/career/credential-export`. Roll back by
reverting the change; no browser persistence is used. The API contract must be
available before rollout.
