# Process addendum: routine-os

This file holds the delivery process for this repository. References to numbered workflows (01–07) point to the owner's general process, which is not stored here. Where the two differ, this file applies to this repository.

Status: DRAFT, for review

## Human roles

One person holds all four gates for now.

| Role | Gate | Holder |
|---|---|---|
| Product owner | Gate 1: plan approval, GO, Preempt field | Felipe Gama (`felipegams`) |
| Human PR reviewer | Gate 2: code approval | Felipe Gama |
| UAT owner | Gate 3: UAT sign-off | Felipe Gama |
| Release owner | Gate 4: merge and production deploy | Felipe Gama |

## Branches and pull requests

- `main` is the only long-lived branch. It is the production branch, served by GitHub Pages.
- Features: `feature/<issue-number>-<short-slug>`, created by the team lead after GO (workflow 01).
- Chores and bugs: `chore/<slug>` or `fix/<issue-number>-<slug>`, following workflow 05.
- Every change reaches `main` through a pull request. Nothing is pushed directly to `main`.
- Merges are fast-forward only.
- Before merge, the PR must pass CI and be approved by the human PR reviewer.

## Tests and CI

- Test command: `node scripts/run-tests.js`. It runs the logic tests from `tests.html` in Node, without a browser.
- Syntax check: `node --check js/*.js`.
- CI: `.github/workflows/ci.yml` runs both on every pull request and on pushes to `main`.
- Manual check: open `index.html` in a browser at 360px width. This is not automated yet. Workflow 04 requires the tester to record any manual UI check, so it is listed here until automated tests exist.

## Versioning

- The version lives in the `VERSION` file at the repository root, in semantic form (`MAJOR.MINOR.PATCH`). The current version is `0.4.0`.
- Workflows 02 and 07 require a patch bump in every fix and hotfix commit: increase the last number in `VERSION` in the same commit.
- Features bump the minor version and reset the patch to 0. Breaking changes to the stored data bump the major version.

## Release and deploy

- Deploy target: GitHub Pages, from the `main` branch, root folder.
- Public URL: https://felipegams.github.io/routine-os/
- A release is the merge to `main`. Pages rebuilds automatically; check the build status with `gh api repos/felipegams/routine-os/pages/builds/latest`.
- Rollback: revert the merge commit on `main` through a pull request. Do not hotfix a bad release (workflow 07).

## Data

- User data lives only in the browser's localStorage, under the key `routine-os:v1`.
- Any change to the stored shape needs a migration in `js/storage.js` and an updated backup validator. Test migrations against an exported v1 file before release.
- `routine-os:theme` holds the chosen colour theme. It is a UI preference, not part of the stored data, so the backup does not include it.
- `routine-os:lang` holds the chosen language (`pt-BR` or `en`, default `pt-BR`). Like the theme, it is a UI preference and is not part of the backup.
- The theme and language keys have no migration and no backup validation. Changing their values needs no data change.

## Working with Claude Code

- Work on a `feature/`, `fix/` or `chore/` branch, never directly on `main`.
- After the plan is approved, feature implementation is delegated to the developer agent (`senior-dev` or `junior-dev`).
- No commit, push or PR without the human's go-ahead.
- Bump `VERSION` in every fix (patch) and feature (minor). Docs-only chores do not bump it.
- Checks before a PR: `node scripts/run-tests.js` (logic tests), `node --check js/*.js js/i18n/*.js` (syntax). CI also runs `node scripts/browser-tests.js` (Firefox).
- If this file does not cover the task, say so and ask before changing anything.

## Known gaps

- No branch protection on `main`. Nothing technical prevents a direct push yet.
- No automated UI tests. UAT is manual.
- The `process/` workflows are not stored in this repository.

## Changelog of this file

- Initial draft, covering stage 1 (retroactive).
