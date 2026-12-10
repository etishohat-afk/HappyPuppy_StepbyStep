# HappyPuppy app notes

Sessions, consent, recommendations, alerts and training, in one place.
All texts and demo rows are mock data for a course project.

## Purpose of this file

`database_backup.sql` holds the schema and the demo data, but it does not explain
*why* the tables look the way they do or *how* the app is meant to use them. This
file is the plain-language companion to it. For each feature it says:

- which tables and columns are involved and what they mean,
- the rules behind them (for example "exactly one of `alert_medid` and `alert_type`"),
- the example queries the backend can use.

Why it is needed:

- **For teammates:** everyone develops against the same Neon database, so they need
  one place to learn what a table is for before using or changing it.
- **For the backend:** the example queries show the intended way to read and write
  each feature, so the code and the schema stay consistent.
- **For the class presentation:** it gives a short, readable explanation of each
  feature that can be used when presenting the project.
- **For keeping things in sync:** `AGENTS.md` requires that a change to a table or
  column also updates the related docs. This file is that place, so change it in the
  same change as `database_backup.sql`.

## App sessions

Database-backed sessions are used after signup and login. The server stores a
SHA-256 hash of a random session token in `public.app_sessions` and sends the
raw token only in an `HttpOnly`, `SameSite=Lax` cookie named
`happy_puppy_session`. The cookie is marked `Secure` in production and expires
after 30 days.

Signup writes the user, consents, and initial session in one database
transaction. Login creates a new session. Requests to `/app` and `/api/me`
require a valid, unexpired session; visiting `/` while signed in redirects to
`/app`. `POST /api/logout` revokes the current session and clears the cookie.

After signup, `/app?setup=dog` welcomes the new user by name and collects their
dog's details. Dog type and subtype options come from `public.dogsparams`; the
selected subtype row's `doprm_id` is stored in `dogs.dog_type`. The server sets
the owner from the signed-in user, uses the database default for `dog_updatedt`,
and sets `dog_isactive` to `1`. Sign-in opens the authenticated `/app` screen.

On sign-in, `GET /api/dogs` returns the signed-in user's dog IDs and names only.
If there are no dogs, the app opens the existing dog-details form. If there is
one dog, its plan loads automatically; if there are several, the user chooses
which plan to view. The list endpoint requires a valid session and scopes its
query to that user's `dog_owner`.

The dog form requires a name, type, subtype, weight, birthdate, activity level,
and sex. Optional checkboxes default to `0`. `dog_activitylevel` is required in
both the form and `database_backup.sql`.

After saving the first dog, the app opens its personal growth plan and stores the
dog ID in the `/app?dogId=<id>` URL so the plan can be loaded again after a
refresh. `GET /api/dogs/:dogId/program` requires a valid session and returns data
only when the dog belongs to the signed-in user; unknown and other users' dog IDs
both return `404`.

The plan uses `dogstatus` to calculate age and weight levels from the dog's
birthdate, weight and breed parameters. It displays the matching existing
`foodrecommendation` text as one combined food-and-feeding recommendation,
activities from `dailyactivity` matching the dog's activity level, and training
exercises not yet recorded in `dogtraining`. Training exercises are ordered by
their level and ID. If the dog is less than one month old, no food level is
available and the screen says so instead of inventing a recommendation.

The profile summary also displays the saved activity, sex, first-dog,
special-needs and spayed/neutered values. The `specialconditions` and
`dogspecialneeds` tables are not implemented, so a dog flagged as having special
needs gets a clear notice that the plan cannot tailor advice to those needs.
`dogmedications` records existing medication and is not a recommendations
source; the plan explicitly says that no medication recommendations are
available and directs users to a veterinarian. The update button is a disabled
placeholder until the dog-edit flow is implemented. All recommendation texts
and data are mock course-project content, not verified veterinary advice.

### Database setup

`database_backup.sql` includes the `app_sessions` table. Load it into a clean
database; there is no separate migration.

The session token itself is never stored in the database. Sessions are removed
when users log out or are deleted. Expired sessions are cleaned up when a new
session is created.

| Column       | Type                                    | Meaning                                                |
|--------------|-----------------------------------------|--------------------------------------------------------|
| `token_hash` | `text NOT NULL`, primary key            | SHA-256 hash of the session token.                     |
| `user_id`    | `integer NOT NULL`                      | Owner; references `users(user_id)` with cascade delete. |
| `expires_at` | `timestamptz NOT NULL`                  | When the session stops being valid.                    |
| `created_at` | `timestamptz NOT NULL`, default `now()` | When the session was created.                          |

## Consent types

`userconsent.cns_type` must be a code from the `consenttype` lookup table
(`marketing`, `ai_usage`); a foreign key rejects anything else.
`marketing` is the optional signup checkbox. `ai_usage` is recorded the first time
the user opens the AI chat (see `docs/AI_CHAT.md`); the chat then skips the consent
question. The latest row per user and type is the current state. To allow a new
consent type, insert a row into `consenttype` in `database_backup.sql`.

## Food recommendations

Recommendations depend on three **age levels** (1 puppy, 2 adult, 3 senior) and
three **weight levels** (1 underweight, 2 normal, 3 overweight). There are no
separate `age` or `weight` tables; the levels are defined per breed.

| Table / view          | Purpose |
|-----------------------|---------|
| `dogsparams`          | One row per breed/sub-type. Holds the age boundaries (`doprm_puppytomonths`, `doprm_adulttomonths`, in months) and the normal weight range for each age level (`doprm_puppy_*`, `doprm_adult_*`, `doprm_senior_*`). Below the range = underweight, above = overweight. |
| `foodrecommendation`  | The 9 food texts, one per (`forec_agelevel`, `forec_weightlevel`). Shared by all breeds. |
| `dogstatus` (view)    | Per dog: age in months, age level and weight level, worked out from `dog_birthdate`, `dog_weight` and the dog's breed. Nothing is stored, so it stays correct when the weight changes. |
| `specialconditions`   | **Future work, commented out** in `database_backup.sql` (not created): special conditions with their diet/activity advice. `dogspecialneeds` is commented out with it. |

All values are mock data for a course project: the puppy range is 30%-70% of the
adult range, the senior range is 90%-105% of the adult range, and larger breeds
become senior earlier (84 months for large, 96 for medium, 108 for small). The
texts are general placeholders. All of these can be replaced in `database_backup.sql`.

## Daily activity checklist

Each dog has an activity level in `dogs.dog_activitylevel` (1 low, 2 medium, 3 high).

| Table / column                | Purpose |
|-------------------------------|---------|
| `dailyactivity`               | The recommended daily activities for each activity level (`dact_activitylevel`). `dact_type` is the kind of activity (`activitytype`). |
| `dogactivitylog.actlog_dailyid` | The done marks live in the normal activity log. A log row with `actlog_dailyid` set means "this dog did this checklist item" at `actlog_date`, so it also shows in the activity journal. |

The list starts clean every day with no cleanup job. A day's list is the recommended
activities of the dog's level, and an item is "done" only if it has a completed log row
dated today. Old rows stay as history.

Today's checklist for a dog (`$1` = dog id):

```sql
SELECT a.dact_id, a.dact_name,
       EXISTS (SELECT 1 FROM public.dogactivitylog l
                WHERE l.actlog_dogid = g.dog_id AND l.actlog_dailyid = a.dact_id
                  AND l.actlog_completed = 1
                  AND l.actlog_date >= current_date AND l.actlog_date < current_date + 1) AS done
  FROM public.dogs g
  JOIN public.dailyactivity a ON a.dact_activitylevel = g.dog_activitylevel
 WHERE g.dog_id = $1
 ORDER BY a.dact_id;
```

Mark as done (once per item, the app should check `done` first):
`INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_notes, actlog_dailyid) SELECT $1, dact_type, dact_name, dact_id FROM public.dailyactivity WHERE dact_id = $2;`
Undo: `DELETE FROM public.dogactivitylog WHERE actlog_dogid = $1 AND actlog_dailyid = $2 AND actlog_date >= current_date;`

## Alerts (daily reminders)

The user sets a time of day and the app notifies him every day at that time.

| Column | Purpose |
|--------|---------|
| `alert_dogid` | The dog the alert is for. |
| `alert_medid` | Set for a medication alert (`dogmedications`). |
| `alert_type` | Set for an activity alert (`activitytype`). |
| `alert_time` | The hour of the day to notify. |
| `alert_active` | 1 = on, 0 = paused. |
| `alert_lastsentdt` | When it was last sent, so it is not sent twice on the same day. |

Exactly one of `alert_medid` and `alert_type` must be set (a CHECK enforces this).
Alerts due now and not yet sent today:

```sql
SELECT * FROM public.alerts
 WHERE alert_active = 1 AND alert_time <= localtime
   AND (alert_lastsentdt IS NULL OR alert_lastsentdt < current_date);
```

After notifying: `UPDATE public.alerts SET alert_lastsentdt = now() WHERE alert_id = $1;`

Deleting a dog or a medication deletes its alerts. The rows in the file are mock data.

## Training exercises

One-time exercises, the same for every dog and breed.

| Table         | Purpose |
|---------------|---------|
| `training`    | The exercises. `trn_level`: 1 must know (for example no peeing in the house), 2 good to know, 3 bonus tricks. |
| `dogtraining` | One row = this dog already completed this exercise. |

Exercises with no row for the dog are the ones still to recommend (lowest level first),
so a completed exercise is never recommended again. Next exercises for a dog:

```sql
SELECT t.trn_id, t.trn_level, t.trn_name, t.trn_description
  FROM public.training t
 WHERE NOT EXISTS (SELECT 1 FROM public.dogtraining x
                    WHERE x.dtrn_trainingid = t.trn_id AND x.dtrn_dogid = $1)
 ORDER BY t.trn_level, t.trn_id;
```

Mark as completed: `INSERT INTO public.dogtraining (dtrn_dogid, dtrn_trainingid) VALUES ($1, $2) ON CONFLICT DO NOTHING;`

Deleting a dog deletes its rows in both log tables.
