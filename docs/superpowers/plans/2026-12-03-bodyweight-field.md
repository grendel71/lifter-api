# Bodyweight Field Implementation Plan

**Goal:** Store a bodyweight (lbs) per lifter. Users can enter and change it on the profile page. The API returns it and accepts it on update. Existing users show `0` until they set it.

**Design decisions (change these now if you disagree):**
1. **Storage:** new `bodyweight` column on `lifters`, next to squat/bench/deadlift. It is lifter performance data, and it keeps the existing `performance` and `updatePerformance` endpoints in use. No new endpoint.
2. **Type and unit (confirmed):** integer lbs, `0 <= x < 10000`, the same as lifts. `0` means "not set".
3. **Migration:** `0005` adds the column `NOT NULL` with `server_default="0"`. Postgres backfills existing rows with 0. The default stays in place, so `create_all` and raw inserts also get 0. Lift columns have no default, so this deviates from the pattern. It is deliberate: "no bodyweight" is a valid state.
4. **Leaderboard:** the ranking and total are unchanged. The bodyweight column and ranking by weight class or ratio are out of scope. Bodyweight is shown on the profile page and in the leaderboard's expanded detail row only (confirmed, no table column).
5. **Privacy (confirmed):** `/performance` is already public, so bodyweight is public too. No auth change.

## File structure

| File | Action |
|---|---|
| `src/api/leaderboard/schema.py` | Add `Lifter.bodyweight` |
| `src/api/leaderboard/requestclass.py` | Add to `LifterResponse` and `UpdateUser` |
| `src/api/main.py` | Create, read, update paths |
| `migrations/versions/0005_add_lifter_bodyweight.py` | Create |
| `frontend/src/types.ts` | Add `bodyweight` to types |
| `frontend/src/api.ts` | Pass `bodyweight` through |
| `frontend/src/components/ProfileEditor.tsx` | New input, validation, payload |
| `frontend/src/components/LeaderboardTable.tsx` | Show in detail row |
| `frontend/src/**/*.test.*` | Tests, see below |

## Constraints (do not break)
- Existing frontend tests: after login only ONE element may match each of `/username/i`, `/password/i`, `/display name/i`, `/squat/i`. Name the new label **"Bodyweight (lbs)"**, with no word that matches those patterns. Existing tests with mocked `/performance` responses that lack `bodyweight` must still pass, so the frontend uses `perf.bodyweight ?? 0`.
- The `updatePerformance` body is partial (`exclude_unset`, `exclude_none`). Keep that. Old clients that omit `bodyweight` must keep working.
- The backend has no test suite. Task 1 adds a minimal one (see below).

---

## Task 1: Backend model, schemas, endpoints

- [ ] `schema.py`: in `Lifter`, add
  `bodyweight: Mapped[int] = mapped_column(nullable=False, server_default="0")`.
- [ ] `requestclass.py`:
  - Add `Bodyweight = Annotated[int, Field(ge=0, lt=10000)]` (or reuse `Lift`; a separate alias is clearer).
  - `LifterResponse`: add `bodyweight: int`. Do NOT include it in `total`.
  - `UpdateUser`: add `bodyweight: Bodyweight | None = None`.
- [ ] `main.py`:
  - `create_user`: `Lifter(..., bodyweight=0)`.
  - `read_performance`: pass `bodyweight=lifter.bodyweight`.
  - `update_user`: extend the loop to `("squat", "bench", "deadlift", "bodyweight")`.
  - The `"No fields to update"` branch already covers a bodyweight-only update. Note it returns 404, which is wrong (400 or 422), but that is existing behaviour and out of scope.
- [ ] Tests (add `tests/` with pytest and httpx `AsyncClient`, or at least the pydantic checks if no test DB is available):
  - `UpdateUser(bodyweight=-1)` and `UpdateUser(bodyweight=10000)` raise `ValidationError`.
  - `LifterResponse(...).total` excludes bodyweight.
  - If a DB is available: register, `GET /performance` gives `bodyweight == 0`, PUT `{"bodyweight": 185}` gives 200, and GET gives 185. PUT with only `name` leaves bodyweight alone.

## Task 2: Migration `0005`

- [ ] Create `migrations/versions/0005_add_lifter_bodyweight.py`:

```python
"""add bodyweight column to lifters

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-03
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # server_default backfills existing lifters with 0 (= not set) and is kept
    # so inserts that omit the column also get 0.
    op.add_column(
        "lifters",
        sa.Column("bodyweight", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_column("lifters", "bodyweight")
```

- [ ] Verify against a scratch Postgres: `alembic upgrade 0004`, insert a user and lifter, `alembic upgrade head`, check that `SELECT bodyweight FROM lifters` gives 0. Then `alembic downgrade 0004` and `alembic upgrade head` again.
- [ ] **Caveat to check:** `init_db()` runs `create_all` on startup. On a fresh DB it creates the table with the column, and `alembic upgrade` then fails on "column already exists" (or the reverse for 0001-0004). Check how deployments apply migrations (the Dockerfile CMD runs only uvicorn). If migrations are run manually, document the order in the PR. `create_all` never alters existing tables, so existing prod DBs need `alembic upgrade head` before the new backend serves traffic. Otherwise `/performance` returns a 500 because the column is missing.

## Task 3: Frontend types, API, profile editor

- [ ] `types.ts`: add `bodyweight: number` to `LifterResponse` and `LeaderboardEntry`. Add `bodyweight?: number` to `UpdateUserPayload`.
- [ ] `api.ts` (`fetchUsersWithPerformance`): set `bodyweight: perf.bodyweight ?? 0` in the success entry and `bodyweight: 0` in the fallback entry. `updateUserPerformance` needs no change.
- [ ] `ProfileEditor.tsx`:
  - State `const [bodyweight, setBodyweight] = useState("0")`. In `load()`, `setBodyweight(String(perf.bodyweight ?? 0))`.
  - Add `["Bodyweight", parsedBodyweight]` to the validation loop. The message stays "must be a whole number between 0 and 9999".
  - Send `bodyweight: parsedBodyweight` in the payload.
  - Add a field above the lifts grid: label "Bodyweight (lbs)", `id="profile-bodyweight"`, `type="number" min=0 max=9999 step=1`, with a hint "0 means not set".
  - Change the subtitle to "Edit your display name, bodyweight, and personal records".
  - The success message "Profile and lifts updated!" stays unchanged. Existing tests may match it.
- [ ] Tests: add to `ProfilePage.test.tsx`, appending only, and to `api.test.ts`:
  - The mocked `/performance` returns `bodyweight: 180`, and the field shows 180.
  - It is 0 when the response lacks `bodyweight`.
  - Submitting sends `bodyweight` in the PUT body.
  - An invalid value (-5) shows the error and makes no request.

## Task 4: Leaderboard detail row

- [ ] `LeaderboardTable.tsx`: in the expanded `detail-list`, add `<div><dt>Bodyweight</dt><dd>{entry.bodyweight} lbs</dd></div>`. The table header and ranking stay as they are.
- [ ] `LeaderboardTable.test.tsx` must not be edited (see constraints). Its fixtures are typed `LeaderboardEntry`, so check whether adding a required `bodyweight` breaks `tsc`. If it does, make the field optional on `LeaderboardEntry` (`bodyweight?: number`) and render with `entry.bodyweight ?? 0`. Test the new row in a new test file.
- Users with no bodyweight show `0 lbs`, as requested. No special-casing.

## Task 5: Verify

- [ ] Backend: run pytest, and start the app against a migrated scratch DB. `curl` the PUT then the GET.
- [ ] Frontend: `cd frontend && npm test && npx tsc --noEmit && npm run build`.
- [ ] Manual: log in as an existing (pre-migration) user and check 0 shows. Set 185, reload and check it persists. Check the admin editing another user's bodyweight via `updatePerformance`, which already allows that.

## Rollout order
1. Run `alembic upgrade head`.
2. Deploy the backend.
3. Deploy the frontend. The new frontend against the old backend degrades gracefully because of `?? 0`, but the old backend ignores or 422s an unknown `bodyweight` field (pydantic ignores extras by default, so it silently drops it).

## Open questions
None. Integer lbs, public, and detail-row-only were all confirmed.
