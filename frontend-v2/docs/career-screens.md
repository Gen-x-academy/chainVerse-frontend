# Career screens (frontend-v2)

Most career routes render `CareerScreen` with a per-feature config. Specialized
workflows such as resume generation and credential export use typed custom
components for previews and delivery.

## Dependencies
The screens call a career API that is not part of this repository:
`GET /career/me`, `GET|POST /career/<resource>` and
`POST /career/<resource>/{id}/actions/{action}` with `If-Match` and `Idempotency-Key`.

## Privacy and authorization
Roles come from `/career/me`; access is denied until they load. Records from another
tenant are not rendered. UI checks are a convenience: the server must enforce them.
Form values are not logged and no analytics events are emitted.

## Accessibility
Labelled controls, `role="status"` / `role="alert"` announcements, keyboard-operable
native elements. No manual screen-reader or responsive audit has been run.

## Rollout and rollback
Routes live under `/career` and are not linked from navigation. To roll back, revert
the pull request; no client data is persisted.
