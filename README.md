# Gym Social

A social workout log. You record a session set by set, follow other lifters, like their workouts, and see where a lift ranks by estimated one-rep max per kilogram of bodyweight.

The API is FastAPI and PostgreSQL. The UI is a small React app: a home feed, a session logger, a profile, and communities.

![Gym Social mobile screens](frontend/liftlog-preview.png)

The login and register screens use the wordmark LIFTLOG. The rest of the app says Gym Social.

## Stack

- Python, FastAPI, SQLAlchemy 2, PostgreSQL, Alembic
- JWT access tokens and rotating refresh tokens (`pwdlib` / Argon2)
- React 19, React Router, Vite
- pytest, Ruff, GitHub Actions
- Docker Compose, gunicorn, optional S3 for photos and Redis for the rate limiter

## What you can do

- Register with email, username, password, bodyweight, and height. Usernames are unique ignoring case, and you can sign in with either the username or the email.
- Log a workout with exercises and sets. Visibility is `public`, `followers`, or `private`. Only the owner can edit or delete it. Anyone else gets 404 for a private workout, and for a followers-only workout unless they follow the owner.
- Personal records are stored on the set when the workout is saved. A set is a record when its weight beats every earlier set of that exercise, in order of time. Editing or deleting a workout replays that history.
- Like a workout. A second like returns 409 instead of creating a duplicate.
- Attach one JPEG, PNG, or WebP photo, up to 5 MB. The file type is taken from the bytes, not the browser's content type. Local files are served from a signed URL that expires. With `S3_BUCKET` set, the API stores the file in a private bucket and returns a presigned link.
- Open a feed with `discover`, `following`, or `mine`, filter by exercise, muscle group, and date, and page with a cursor. `prs_only=true` returns only workouts that contain a personal record.
- Read a profile: workouts logged, who you follow, volume and session share by muscle group for the current week in your time zone, records this month, and your best sets with a rank.
- Create, join, and leave communities. A community rank only counts that community's members.
- Rankings use the Epley estimate (`weight × (1 + reps / 30)`, and a single is left as the weight lifted) divided by bodyweight. Other lifters contribute only their public workouts. Your own private workouts still count on your profile. Height is stored and shown. It is not part of the formula.

## Layout

```
app/
  core/        settings, tokens, logging, rate limit
  db/          engine and session
  models/      tables
  schemas/     request and response models
  routers/     HTTP routes
  services/    queries and the rules above
alembic/       migrations
frontend/      React app
deploy/        nginx and systemd files used by the VPS deploy
tests/
```

Routers stay thin. Services own the queries. The feed loads a page of workouts with `selectinload`, then two queries for like counts, so the query count does not grow with the page size.

## Run locally

These commands were run against PostgreSQL 16 and Python 3.14, the version CI and the Docker image use.

Create a database named in `.env` (the example uses `fastapi`) and a second one ending in `_test` for pytest (`fastapi_test`). Copy `.env.example` to `.env` and set `SECRET_KEY` to at least 32 characters (`openssl rand -hex 32`).

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --reload
```

The API is under `/api/v1`. Interactive docs are at http://127.0.0.1:8000/api/v1/docs. `GET /health` returns `{"status": "ok"}`.

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. In development the app calls `http://127.0.0.1:8000`. For a production build served by the API itself, leave `VITE_API_URL` empty so requests stay on the same origin. If you set it, set the origin only (`https://example.com`), not a path. The API prefix `/api/v1` is added in code.

`docker compose -f docker-compose.dev.yaml up --build` starts Postgres and the API. The compose file supplies a dev-only `SECRET_KEY`. Run the frontend on the host with `npm run dev`.

## Tests

```bash
python -m ruff check app tests alembic/env.py
python -m ruff format --check app tests alembic/env.py
python -m pytest
```

```bash
cd frontend
npm test
npm run build
```

Backend tests need Postgres and a database name ending in `_test`. They run the real migrations once, then roll each test back. Set `SECRET_KEY` (32 characters or more) and the `DATABASE_*` variables, or `TEST_DATABASE_URL`.

```bash
PGPASSWORD=postgres psql -h localhost -U postgres -c "CREATE DATABASE fastapi_test"
```

## API

All paths below are under `/api/v1`. Workout, feed, profile, and community routes require `Authorization: Bearer <access token>`.

| Method | Path | What it does |
| --- | --- | --- |
| `POST` | `/users/` | Register. Body: `email`, `username`, `password`, `bodyweight_kg`, `height_cm` |
| `POST` | `/login` | Form fields `username` (username or email) and `password`. Returns access and refresh tokens |
| `POST` | `/refresh` | `{"refresh_token": "..."}`. Returns a new pair. The old refresh token stops working |
| `POST` | `/logout` | `{"refresh_token": "..."}`. Revokes that refresh token |
| `GET`, `PATCH` | `/users/me` | Read or update `username`, `bodyweight_kg`, `height_cm`. Those fields cannot be set to null |
| `GET` | `/users/me/profile?tz=Europe/London` | Weekly volume, records, rankings. `tz` is an IANA time zone |
| `GET` | `/users/{id}` | Public profile: `id` and `username` only |
| `POST`, `DELETE` | `/users/{id}/follow` | |
| `POST` | `/workouts/` | Create a workout |
| `GET`, `PATCH`, `DELETE` | `/workouts/{id}` | `PATCH` and `DELETE` are owner-only |
| `POST` | `/workouts/{id}/photo` | One JPEG, PNG, or WebP, up to 5 MB |
| `POST`, `DELETE` | `/workouts/{id}/like` | |
| `GET` | `/feed/` | `scope` (`discover`, `following`, `mine`), `exercise`, `muscle_group`, `performed_from`, `performed_to`, `limit`, `cursor`, `prs_only` |
| `GET`, `POST` | `/communities/` | |
| `POST`, `DELETE` | `/communities/{slug}/join` | |

```json
{
  "notes": "easy session",
  "performed_at": "2026-10-18T09:00:00Z",
  "visibility": "public",
  "exercises": [
    {"name": "Bench press", "muscle_group": "chest", "sets": [{"reps": 8, "weight": 80}]}
  ]
}
```

`muscle_group` is one of `chest`, `back`, `shoulders`, `arms`, `legs`, `core`, `full_body`. Names such as `quads` or `lats` are mapped to those. A catalogue lift such as `Bench press` keeps the catalogue muscle group. Any other name becomes that lifter's own exercise.

A timestamp with no offset is treated as UTC.

The feed returns `{"items": [...], "next_cursor": "..."}`. Pass `next_cursor` back as `cursor`. It is `null` on the last page.

`GET /media/{file}` serves a local photo only when `exp` and `sig` match the link the API issued. The link expires after `S3_URL_EXPIRE_SECONDS` (one hour by default).

## Deploy

GitHub Actions (`.github/workflows/build-deploy.yml`) runs Ruff, migrations, pytest, the frontend tests, and the frontend build on every push and pull request.

- **Vercel.** The app deploys through Vercel's GitHub integration: a push to `main` goes to production, and each pull request gets a preview URL. `vercel.json` uses the FastAPI preset with `index.py` as the entry point and runs `scripts/vercel-build.sh`, which builds the React app into `frontend/dist` and, on production deploys only, runs `alembic upgrade head`. Set `SECRET_KEY` (at least 32 characters) and `CORS_ORIGINS` in the Vercel project. A Neon Postgres database attached through the Vercel integration sets `DATABASE_URL`. Vercel functions can only write to `/tmp`, so without `S3_BUCKET` uploaded photos are temporary.
- **Docker.** `docker compose -f docker-compose.prod.yaml up -d` starts Postgres, Redis, a one-off migration, and the API. Set `DATABASE_PASSWORD`, `SECRET_KEY`, and `CORS_ORIGINS`. Set `S3_BUCKET` to store photos in S3. The image runs as a non-root user.
- **VPS.** When `DEPLOY_ENABLED` is `true`, a push to `main` that passes CI runs `deploy/deploy.sh` over SSH. That script needs `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, and `DEPLOY_USER`.

## Notes on the design

**Records are written, not recomputed on read.** Flagging a record means looking at the lifter's history for that exercise. Doing that on every feed read was one query per exercise per workout. `is_pr` is written on save, and the touched exercises are replayed when a workout is edited or deleted.

**A record is the heaviest weight so far, in time order.** Rankings are a different number: estimated one-rep max per kilogram of bodyweight, so `10 × 100 kg` can outrank `1 × 120 kg`. A single is not inflated by the Epley formula.

**Rankings stay in Postgres.** Each lifter's best estimate, then `rank()` and a percentile, are window functions. Community ranks use the same query limited to members.

**The feed uses a cursor.** Pages are ordered by `(performed_at, id)` rather than `OFFSET`.

**Likes, follows, and joins don't check-then-insert.** They use `INSERT ... ON CONFLICT DO NOTHING`, so two requests at once don't produce a 500.

**Catalogue exercises are shared and fixed.** A custom exercise belongs to one lifter, so one person's muscle group doesn't rewrite everyone else's.

**Refresh tokens are single use.** Refreshing issues a new pair and revokes the old token. Presenting a revoked token again revokes every session for that user. The browser shares one refresh request across concurrent 401s, so a few expired calls don't look like a stolen token. The access token is stateless and stays valid until it expires (30 minutes by default). Logout revokes the refresh token.
