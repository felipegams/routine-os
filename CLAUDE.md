# Claude notes for routine-os

## Delivery workflow

This project follows a delivery process. Before you change code, open a branch, open a PR, bump the version or release anything, check which workflow applies. Do not assume the workflow is already known from earlier sessions.

- Project specifics: `process.md` in this repository.
- General workflows (01–07): `~/Projetos/process/workflows/`, with an index in `~/Projetos/process/README.md`. Read the one that matches the task (feature intake, task execution, review, testing, issue triage, UAT, release).
- If the workflow for the task is unclear, or the files above are not available, say so and ask before changing anything.

Points that usually matter here (confirm them in the workflow files when they apply):

- Work on a feature or fix branch, never directly on `main`.
- Feature work is delegated to the developer agent (`senior-dev`) after the plan is approved.
- Do not commit, push or open a PR without the user's go-ahead.
- Bump `VERSION` in every fix (patch) and feature (minor).

## Running and testing

- Logic tests: `node scripts/run-tests.js`.
- Syntax: `node --check js/*.js js/i18n/*.js`.
- Browser tests (CI, Firefox): `node scripts/browser-tests.js`.
