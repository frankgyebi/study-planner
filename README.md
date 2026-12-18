# 02 — Study Planner ("Studybook")

A student productivity app: subjects, tasks and assignment deadlines, a weekly timetable
with clash detection, daily study goals, a completed-lesson log, reminders and progress charts.

> Runs completely on its own. Nothing here depends on the other nine projects.

## Features

| Feature | How it works |
|---|---|
| Subject management | Name, course code, lecturer, colour, weekly target. Deleting a subject cascades to its timetable blocks and lessons and unlinks (keeps) its tasks |
| Study task management | Create/edit/delete, one-click status cycle **to do → doing → done** with `completedAt` bookkeeping |
| Assignment deadlines | `kind` of task/assignment/revision/exam, priority, deadline, estimate; filters for overdue / today / this week / upcoming |
| Weekly timetable | 7-day × 07:00–21:00 grid; click a cell to create a block; **the server rejects overlapping blocks with `409`** |
| Daily study goals | One target per day; progress is computed from the minutes actually logged that day |
| Progress tracking | Minutes/day bar chart, per-subject weekly progress vs target, task completion rate, **study streak** |
| Reminders | Stored with a due time; the client polls `/reminders/due` every 60 s and raises a toast + Web Notification |
| Completed lessons | Topic, duration, confidence (1–5) and notes — the single source of truth for every progress number |
| Guest access | Try the planner without an account; guest changes are saved in that browser only |

## Requirements

Node.js 18+ and MongoDB 5+ (local or Atlas).

## Setup

```bash
cd 02-study-planner
npm install
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # paste into JWT_SECRET
npm start
```

Open <http://localhost:4002>.

On the hosted GitHub Pages site, **Continue as guest** opens a private, browser-local planner. Guest data is stored in that browser profile and is not synced or backed up. Account sign-in and registration require the Node.js API and MongoDB server.

### Environment variables

| Variable | Required | Default |
|---|---|---|
| `PORT` | no | `4002` |
| `MONGODB_URI` | **yes** | `mongodb://127.0.0.1:27017/study_planner` |
| `JWT_SECRET` | **yes** (≥32 chars) | — |
| `JWT_EXPIRES_IN` | no | `7d` |
| `COOKIE_SECURE` | no | `0` (set `1` behind HTTPS) |

### Demo data

```bash
npm run seed    # 4 subjects, 7 tasks, 7 timetable blocks, ~4 weeks of lessons, goals, reminders
# sign in with demo@studybook.test / demo12345
```

## API

Base URL `/api`. All planner routes require the session cookie.

| Method | Endpoint | Body / Query | Notes |
|---|---|---|---|
| `GET` | `/health` | — | DB connection state |
| `POST` | `/auth/register` | `{name, email, password, institution?}` | `201` + cookie |
| `POST` | `/auth/login` | `{email, password}` | `200` + cookie |
| `POST` | `/auth/logout` · `GET /auth/me` | — | — |
| `GET` | `/subjects` | — | sorted, archived last |
| `POST` | `/subjects` | `{name, code?, teacher?, colour?, weeklyTargetMinutes?}` | `409` on duplicate name |
| `PATCH`/`DELETE` | `/subjects/:id` | subset / — | delete cascades (see above) |
| `GET` | `/tasks` | `status, kind, subject, q, due(overdue\|today\|week\|upcoming), sort, limit` | returns `{items, counts}` |
| `POST` | `/tasks` | `{title, subject?, kind?, status?, priority?, dueDate?, estimatedMinutes?, details?}` | |
| `PATCH`/`DELETE` | `/tasks/:id` | subset / — | |
| `POST` | `/tasks/:id/cycle` | — | advances the status |
| `GET` | `/timetable` | — | slots with populated subject |
| `POST` | `/timetable` | `{subject, day(0=Mon..6), start"HH:MM", end, kind?, location?}` | `409` if it overlaps |
| `PATCH`/`DELETE` | `/timetable/:id` | subset / — | re-checks overlap |
| `GET` | `/lessons` | `subject, from, to, limit` | `{items, total, totalMinutes}` |
| `POST`/`DELETE` | `/lessons` · `/lessons/:id` | `{subject, topic, minutes, date?, confidence?, notes?}` | |
| `GET` | `/goals` | `day=YYYY-MM-DD` | `{targetMinutes, achievedMinutes, percent, met}` |
| `PUT` | `/goals` | `{day, targetMinutes, note?}` | upsert |
| `GET` | `/reminders` · `/reminders/due` | — | due = unacknowledged and in the past |
| `POST` | `/reminders` | `{message, remindAt}` | |
| `POST` | `/reminders/:id/ack` · `DELETE /reminders/:id` | — | |
| `GET` | `/stats/overview` | `weeks=1..12` | series, bySubject, tasks, streak |

## Testing

```bash
npm start            # terminal 1
npm run test:api     # terminal 2 — 67 assertions
```

Covers validation (`422`), duplicate subject (`409`), **timetable overlap rejection on both create and update**,
status cycling with `completedAt`, goal progress derived from logged lessons, streak computation,
reminder due/ack lifecycle, subject-delete cascade behaviour, cross-user isolation and auth gating.

Manual checks: drag the window to mobile width (the timetable scrolls horizontally, tabs stay reachable),
click an empty timetable cell to pre-fill a block, try to create an overlapping block (red toast with the
clashing block's name), and let the reminder bell count tick when a reminder comes due.

## Structure

```
backend/src/
├── app.js  server.js
├── config/      env + mongo
├── models/      User, Subject, Task, TimetableSlot, Lesson, Goal, Reminder
├── services/    subject, task, timetable (clash logic), lesson, goal, reminder, stats
├── controllers/ planner.controller.js (thin)
├── routes/      auth.routes.js, planner.routes.js
├── middleware/  auth, validate, errorHandler
├── validators/  zod schemas
└── utils/       ApiError, asyncHandler, dates, toJson
frontend/
├── index.html
├── css/styles.css
└── js/{app,api,ui,format}.js
```

### Notes

- **Indexes**: `{user, status, dueDate}`, `{user, subject, dueDate}`, `{user, day, start}`, `{user, date}`, unique `{user, name}` on subjects and unique `{user, day}` on goals.
- **toJSON**: Mongoose runs the child transform before the parent's, so populated refs are flattened by a shared `baseTransform` helper (`utils/toJson.js`) rather than ad-hoc code in each model.
- **Clash detection** lives in `timetable.service.js` and is applied on create *and* update — the UI never decides this on its own.
- Security matches project 01: bcrypt, JWT in an httpOnly SameSite=Lax cookie, helmet CSP with no external origins, zod validation, rate-limited auth.
