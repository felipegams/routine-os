# Roadmap

The project grows in stages. Each stage builds on the previous one, and the data model is designed to stay compatible across them.

## Ground rules (all stages)

- **No secrets in the repository.** This is a public repository, so API keys, tokens and passwords must never be committed. Anything that needs a key must get it from the user's browser or from a server-side proxy.
- **Plain web stack for as long as possible.** Vanilla HTML, CSS and JavaScript, with no build step, unless a stage clearly needs otherwise.
- **Mobile-first.** Every feature must work at 360px wide with no horizontal scroll.
- **Data stays with the user.** Export and import must keep working as the data model grows.

## Stage 1: Basic routine tracker (done)

- Add, edit and archive routines.
- Frequencies: every day, chosen weekdays, every N days.
- Today view with Done, Not done and Skip marks, plus editing yesterday.
- In-page banner with the number of open items. It is best effort and works only while the page is open.
- localStorage with a versioned key, JSON export and import.
- Logic tests in `tests.html`.

## Stage 2: Responsive UI for desktop and mobile (current)

- A stylesheet that works well on phones and on desktop browsers.
- Layout, navigation and spacing adapt to each screen size.
- The mobile-first ground rule still applies: 360px wide with no horizontal scroll.
- Details, such as breakpoints, components and visual design, are defined in issues as they come up, not in this roadmap.

## Stage 3: Gamification

- Points for completed items.
- Streaks per routine and overall.
- Badges for milestones.
- Weekly progress summary.
- Rules for what counts as a miss. Missing a day should be explicit, not guessed, so the data stays honest.

## Stage 4: Other ways to interact with tasks

- Voice input and voice confirmation, using the Web Speech API where it is supported.
- Gesture input, for example through the camera with an in-browser model such as MediaPipe. Camera permission is required.
- Other completion methods chosen per task type, for example a shake gesture, a long press or a photo.
- Each method must have a plain fallback, so no task depends on one device feature.

## Stage 5: Scheduled notifications and check-ins

- Reminders at a set time, such as 30 minutes before a routine.
- Follow-up check 15–20 minutes after the routine's time, to see whether it was done.
- A static page cannot run while closed, so this needs an external push service. The plan is to use [ntfy.sh](https://ntfy.sh) (free) with a small scheduler, for example a free Cloudflare Worker with a cron trigger.
- Notification topics and any tokens are configured by the user, never stored in the repository.

## Stage 6: AI-assisted editing

- The user types a request in plain language, for example "move my English class from Tuesday to Thursday this week".
- The AI does not edit data directly. It returns **structured actions** such as `{ "action": "move", "item": "English", "from": "tue", "to": "thu" }`.
- The app validates each action against the schema, shows a preview and applies it only after the user confirms.
- API keys are never placed in the page. Options are:
  - the user pastes their own key, which stays in their browser; or
  - a free proxy, such as a Cloudflare Worker, holds the key on the server side.
- Free-tier limits change often. Check current limits before choosing a provider.
