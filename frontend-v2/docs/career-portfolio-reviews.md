# Portfolio review requests (CAREER-070)

The request lifecycle and access checks live in
`src/features/career/portfolio-review.ts`; HTTP calls live in
`src/features/career/portfolio-review.service.ts`.

Candidates assign only approved career coaches or mentors and scope each
request to explicit portfolio item IDs. The reviewer can access only those
items, and only while the request is active and before its deadline. The
backend must independently verify reviewer approval, assignment, candidate
ownership, and item scope; client-side checks are for UI behavior, not an
authorization boundary.

Feedback is submitted as a rubric for every requested item, with 1–5 ratings
and comments for clarity, impact, and presentation, plus an overall comment.
The deadline blocks reviewer access and submissions; an open request becomes
expired. Only the requesting candidate may cancel an open request or resolve
submitted feedback.

The service expects these endpoints:

- `GET /career/portfolio-review-requests`
- `GET /career/portfolio-review-requests/{requestId}`
- `POST /career/portfolio-review-requests`
- `POST /career/portfolio-review-requests/{requestId}/feedback`
- `POST /career/portfolio-review-requests/{requestId}/resolve`
- `POST /career/portfolio-review-requests/{requestId}/cancel`

Mutations carry idempotency keys; feedback and state changes also carry the
request version for optimistic concurrency.
