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

Authentication uses a JWT backed by a database session. After signup and login the
server creates a random session id and stores only its SHA-256 hash in
`public.app_sessions`. It then signs a JWT (`jsonwebtoken`, HS256, payload
`{ sub: userId, jti: sessionId, exp }`) and sends it in an `HttpOnly`,
`SameSite=Lax` cookie named `happy_puppy_session`. The cookie is marked `Secure`
in production and the JWT expires after 30 days.

On every protected request the server first verifies the JWT signature and expiry,
then checks that the session row still exists, so logout, password change and
account deletion revoke a token immediately. The signing key comes from the
`JWT_SECRET` environment variable (a dev-only fallback is used when it is unset;
production refuses to start without it).

Signup writes the user, consents, and initial session in one database
transaction. Login creates a new session. Requests to `/app` and `/api/me`
require a valid, unexpired session; visiting `/` while signed in redirects to
`/app`. `POST /api/logout` revokes the current session and clears the cookie.
The signed-in app has a permanent side menu on desktop and a hamburger menu on
mobile. It links to the daily-actions checklist and dog-profile editor, opens the
existing AI chat, and starts account deletion after collecting the user's email,
password and explicit confirmation. The personal plan also has a prominent
daily-actions button.

After signup, `/app?setup=dog` welcomes the new user by name and collects their
dog's details. Dog type and subtype options come from `public.dogsparams`; the
selected subtype row's `doprm_id` is stored in `dogs.dog_type`. The server sets
the owner from the signed-in user, uses the database default for `dog_updatedt`,
and sets `dog_isactive` to `1`. Dog creation and profile updates use the PostgreSQL
procedure `public.upsert_dog`; the API routes call it instead of issuing direct dog
insert/update statements. Sign-in opens the authenticated `/app` screen.
New users start with `user_profile = 2` and `user_person = 3`; these columns are
non-null and have the same database defaults, including for accounts that have
not yet entered dog details.

On sign-in, `GET /api/dogs` returns the signed-in user's dog IDs and names only.
If there are no dogs, the app opens the existing dog-details form. If there is
one dog, its plan loads automatically; if there are several, the user chooses
which plan to view from a dropdown (the plan opens as soon as a dog is selected;
there is no separate button). The list endpoint requires a valid session and scopes its
query to that user's `dog_owner`.

The weight field is a text field that accepts only a dot for fractions (for example 12.5, up to 99.99), so it never shows a locale-specific comma.
The dog form requires a name, type, subtype, weight, birthdate, activity level,
and sex. The special-needs option is disabled in signup and profile editing,
with a note that it will be available later; new dogs default to `0`. Medication
details are optional; when entered, the name, daily frequency, integer dosage,
and one of the fixed units (grams or milliliters) are required. The daily
frequency is stored as a positive integer in `dogmed_frequency`. Optional
free-text notes are stored with the medication in `dogmedications.dogmed_notes`.
These fields are available during signup and profile editing. `dog_activitylevel`
is required in both the form and `database_backup.sql`.

The dog-profile editor is opened from the side menu. Saving changes replaces the
current plan and clears its daily checklist state and completed-training records;
the confirmation dialog explains that the old plan is not retained, and its back
button ("חזרה לעדכון פרטי הכלב") returns to the edit form with the user's changes still filled in. The API only
allows the owner to read or update their own dog: `GET /api/dogs/:dogId/profile`
loads the editable fields and `PUT /api/dogs/:dogId` calls `public.upsert_dog`
to save them and reset the personal plan.

The side menu item "הוספת כלב" lets an existing user add another dog. It opens the
same dog form, empty, with a "חזרה לתוכנית האישית" button to cancel (if no dog was chosen yet, it returns to the dog picker); saving uses
`POST /api/dogs` (a user may own any number of dogs), opens the new dog's plan, and
refreshes the dog picker. From the daily-actions page the item opens `/app?dogId=<id>&menuAction=add-dog`.

Leaving a screen with unsaved edits shows a warning pop-up (shared script
`unsaved-changes.js`). It applies to the personal-details dialog, the dog-update and
add-dog forms, and the daily-actions checklist, and is triggered by the back buttons,
cancel/close (including Escape), the logo, and side-menu items that leave the screen.
"חזרה לעריכה" keeps the screen as it is; "יציאה בלי לשמור" discards the edits. The first
dog form after signup has no screen to go back to and is not guarded.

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

The profile summary displays activity, sex, first-dog and spayed/neutered
values. Special-needs status is saved with the dog but is not yet used to create
recommendations; the special-condition recommendation feature is not implemented.
The plan does not include medication recommendations;
`dogmedications` records user-entered medication and is shown only in the daily
checklist. The update button is a disabled placeholder until the dog-edit flow
is implemented. All recommendation texts and data are mock course-project
content, not verified veterinary advice.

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

## Sharing a dog (owner, co-owner and sitter)

A dog has one owner, `dogs.dog_owner` (the person who created it). The owner (or a co-owner) can
share it with other registered users in one of two roles, chosen in the share dialog. The shares are
stored in `public.dogaccess`: one row per shared user (`dogacc_dogid`, `dogacc_userid`,
`dogacc_role`), unique per dog and user. The owner has no row. Rows are deleted with the dog or the
user (`ON DELETE CASCADE`). `dogacc_role` is `'coowner'` or `'sitter'` (CHECK).

| | owner | co-owner | sitter |
|---|---|---|---|
| see the dog in `GET /api/dogs` (with `role`) | yes | yes | yes |
| plan, checklist, journal, CSV export (read) | yes | yes | yes |
| save the daily checklist (`POST .../checklist`) | yes | yes | yes |
| create, see and delete dog reminders | yes | yes | yes |
| edit form and update (`GET .../profile`, `PUT /api/dogs/:id`) | yes | yes | no (404) |
| list shares, add a co-owner or sitter | yes | yes | no (404) |
| remove a sitter | yes | yes | no (404) |
| remove an owner or co-owner | no (403) | no (403) | no (404) |
| give up their own access (`POST .../leave`) | only if there is a co-owner | yes | yes |

**Nobody can remove an owner.** Owners and co-owners can only give up their own ownership, and only
while the dog keeps at least one other owner, so a dog is never left without an owner:

- `POST /api/dogs/:dogId/leave` removes the caller's own access. A sitter or co-owner just loses
  their row. If the caller is `dog_owner`, the oldest co-owner becomes `dog_owner` (and their
  `dogaccess` row is deleted, so a user is never both). With no co-owner the answer is `409` and
  nothing changes (a sitter does not count as an owner). The dog row is locked in the transaction,
  so two owners can't leave at the same moment.
- Deleting an account follows the same rule: the endpoint calls the
  `CALL public.erase_user(user_id, NULL)` stored procedure, which first runs
  `public.hand_over_dogs(user_id)` and hands each dog that has a co-owner to its oldest co-owner.
  `reapply_erasures` performs the same handover when restoring a backup. Dogs with no co-owner are
  deleted with their owner, as before.

The share dialog ("שיתוף הכלב" in the side menu; owner and co-owners only) asks for the email of a
registered user (case-insensitive) and a role, and the access starts at once (no invitation to
accept). Routes: `GET /api/dogs/:dogId/shares` (owner, people shared with, and `youAreOwner`),
`POST /api/dogs/:dogId/shares` with `{ "email": ..., "role": "coowner" | "sitter" }` (the role
defaults to `sitter`; 400 bad email, bad role, own email or the owner's email; 404 no such user; 409
already shared; to change someone's role remove the sitter and share again) and
`DELETE /api/dogs/:dogId/shares/:userId` (sitters only). Everyone gets "ויתור על הכלב" in the side menu.

The backend decides access with one SQL expression, `dogRoleSql()` in `backend/server.js`
(`'owner'`, the `dogaccess` role, or `NULL`); edit and share routes also require the role to be in
`MANAGER_ROLES` (owner, co-owner). Dogs not owned by the user show "(משותף)" in the dog picker, and
sitters see a note on the plan. Known limit: the checklist logs don't record who saved, so the
"saved by" name is only shown to the owner.

`dogaccess` starts empty: shares are created in the app.

## Forgot my password

The sign-in dialog has a "שכחתי סיסמה" link. The user enters their email and
`POST /api/forgot-password` always answers the same way, whether or not the email has
an account (so it can't be used to find out who is registered). At most 3 links per
email are created per 15 minutes.

If the account exists, the server creates a random one-time token, stores only its
SHA-256 hash in `public.password_resets` (valid 30 minutes, one use, older links of the
same user are deleted) and "sends" the link `/reset-password?token=...`.

**Email is a mock.** `backend/mailer.js` prints the link to the server console
(`[mock mail] Password reset link for ...`); with Docker use `docker logs <container>`.
It prints when `NODE_ENV` is not `production`, or when `MOCK_EMAIL=true` is set
(`MOCK_EMAIL=false` turns it off). Set `APP_BASE_URL` to change the host used in the link.
To send real email, replace the body of `sendResetLink`.

`reset-password.html` asks for the new password (same rules as signup) and calls
`POST /api/reset-password`. In one transaction the token is marked used, the password
hash and salt are replaced and all sessions of the user are deleted. The user then
signs in again. A weak password is rejected without using up the link. The page is sent
with `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and removes the token
from the address bar. Tests: `tests/api/forgot-password.test.js`.

`public.password_resets`: `token_hash` (PK, SHA-256), `user_id` (FK to `users`, cascade
delete), `expires_at`, `used_at` (null until used), `created_at`.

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

The personal plan links to `/app/actions?dogId=...`, a separate checklist page. Its
activities come from `dailyactivity` for the dog's current activity level, training
exercises come from `training` minus exercises already stored in `dogtraining`, and
the five feeding slots are shown separately. The page also shows active medications
for that dog. It does not collect or update weight.

| Table / column | Purpose |
|----------------|---------|
| `dailyactivity` | Recommended activities by `dact_activitylevel`; `dact_type` references `activitytype`. |
| `dogactivitylog.actlog_dailyid` | Latest completed/not-completed state for each recommended activity. A row is saved for every recommended item, including unchecked items. |
| `dogactivitylog.actlog_notes` | The five feeding slots use numeric labels in storage and Hebrew ordinal labels on screen. |
| `dogtraining` | The permanent record of exercises completed; a successful checklist action adds the exercise here. |
| `dogtraininglog` | Latest daily completion state for each currently recommended exercise, including date and save timestamp. Unique per dog and exercise. |
| `dogmedicationlog` | One row per dose marked as given. The number of available doses comes from the integer `dogmed_frequency`; a missing frequency is shown with a warning and skipped. |

`GET /api/dogs/:dogId/checklist` and `POST /api/dogs/:dogId/checklist` require a
signed-in user with access to the dog. Each save runs in a transaction and calls the
PostgreSQL procedure `public.save_dog_checklist`, which replaces the previous checklist
snapshot for that dog: old checklist activity rows, medication dose rows, and training
checklist rows are removed before the current state is written. The API does not issue
separate insert/delete queries for those checklist tables. Other activity journal
entries are preserved. Activity, feeding and training checkboxes only use rows dated
today, so a new day starts unchecked. The latest save time is shown with the account
name. The next page load reads the latest state and its save timestamp from the logs.
The SQL backup includes mock history in `dogactivitylog`,
`dogmedicationlog`, and `dogweightlog` for the class presentation; `dogtraininglog`
starts empty and is populated by checklist saves. Exercises completed in training
are removed from the personal plan; editing the dog's profile clears these completion
records so exercises can reappear in the replacement plan.

## In-app reminders

The "התזכורות שלי" page (`/app/reminders?dogId=...`) is available from the side menu and from a
button at the bottom of the personal plan. It stores reminders for a dog, not for a user: the owner,
co-owners and sitters see the same reminders and checklist updates. A reminder popup is shown only
inside an open app page (the plan, checklist, journal or reminders page); there are no email, SMS,
or operating-system notifications. The popup uses `Puf2.jpeg` and closes with either "בוצע" or
"לא בוצע". "בוצע" updates the same dog activity, training, feeding or medication log used by the
daily checklist; a vet reminder adds a treatment entry to the dog's journal. The updated state is
shared with every person who has access to that dog. The plan shows the latest activity update date
and time, and refreshes it after a reminder is marked done.

The user chooses a reminder type, its related checklist target when relevant, and either a one-time
local date/time or recurring weekdays and one or more local times. Recurring reminders continue
until deleted. In-app checks run every 15 seconds and recurring alerts are presented during the
first 15 minutes after their scheduled time while the app is open. A missed one-time reminder remains
available until each person with access to the dog responds. "לא בוצע" stores only a per-user
acknowledgement for that occurrence and does not change the dog's activity or journal. "בוצע"
stores the same acknowledgement and updates the relevant dog activity or journal. The popup stops
appearing for a person after they respond, and the occurrence is fully dismissed once all current
dog partners have responded.

| Table / column | Purpose |
|----------------|---------|
| `reminders.reminder_id` | Increasing catalogue ID and primary key. |
| `reminders.reminder_name` | The five selectable reminder types: feeding, activity, training, medication and veterinarian. |
| `reminders.reminder_description` | Popup message template; `<שם הכלב>` is replaced with the dog's name. |
| `dogreminder.dogreminder_id` | Increasing reminder record ID and primary key. |
| `dogreminder.dogreminder_dogid` | The dog this reminder belongs to; cascades when the dog is deleted. |
| `dogreminder.dogreminder_reminderid` | Required foreign key to the selected `reminders` catalogue entry. |
| `dogreminder.dogreminder_isrecurring` | True for weekly schedules; false for one-time reminders. |
| `dogreminder.dogreminder_days`, `dogreminder_times` | Recurring weekdays (1 = Monday through 7 = Sunday) and one or more times. |
| `dogreminder.dogreminder_onceat` | Local date and time for a one-time reminder. |
| `dogreminder.dogreminder_feedingslot` | One of the five daily feeding slots, when the type is feeding. |
| `dogreminder.dogreminder_dailyactivityid` | Optional FK to the selected `dailyactivity` target. |
| `dogreminder.dogreminder_trainingid` | Optional FK to the selected `training` target. |
| `dogreminder.dogreminder_medicationid` | Optional FK to the selected active `dogmedications` row. |
| `dogreminder.dogreminder_last_completed_at` | The last scheduled occurrence marked done; prevents duplicate shared updates without storing a user ID. |
| `dogreminderresponse.drr_dogreminderid`, `drr_occurrence`, `drr_userid` | Composite key for one person's response to one scheduled occurrence; responses cascade when the reminder or user is deleted. |
| `dogreminderresponse.drr_response` | `done` or `not_done`; only `done` updates the dog's activity or journal. |

`dogreminder_schedule_check` requires either recurring days/times or one one-time date. The app
validates that the selected target matches its reminder type; foreign keys protect the dog and any
selected activity, training exercise or medication. The seed contains five mock catalogue entries
and one future demo reminder. Routes require sign-in and dog access: `GET /api/dogs/:dogId/reminders`
returns the catalogue, targets and saved reminders; `POST` creates one; `DELETE
/api/dogs/:dogId/reminders/:reminderId` deletes one; and `POST
/api/dogs/:dogId/reminders/:reminderId/response` records "לא בוצע" without changing dog logs, while
`POST /api/dogs/:dogId/reminders/:reminderId/complete` records "בוצע" and updates the selected occurrence.

## Dog journal (screen, period filter, CSV export)

The journal screen is `/app/journal?dogId=...` (`journal.html` + `journal.js`). It is opened with the
"יומן הכלב" button on the plan page or the same item in the side menu (also on the daily checklist
page). The user picks the last week, month (default) or year and sees a table of everything logged
for the dog: activities, weighings and medication doses, newest first. A button downloads the same
period as a CSV file. The page itself needs a login (otherwise it redirects to `/`).

Two API routes share the same checks. Both need a login and the dog must belong to the user
(401 not logged in, 404 not the owner's dog, 400 bad dog id or period):

| Route | Answer |
|-------|--------|
| `GET /api/dogs/:dogId/journal?period=week\|month\|year` | JSON `{ dog: {id, name}, period, entries: [{date, source, type, event, detail}] }` for the table. |
| `GET /api/dogs/:dogId/journal/export?period=week\|month\|year` | The same rows as a CSV file download. |

The period filter is the SQL function `dogjournal_period()`; the routes only add the checks. The table
shows notes with `textContent` (never as HTML). The CSV is built by `backend/csv.js`: it starts with a
UTF-8 BOM so Excel shows the Hebrew correctly, and cells that start with `=`, `+`, `-` or `@` get a
leading `'` so a spreadsheet does not run them as formulas (the screen shows the original text).
A PDF export is not built.

## Legacy alerts table

`public.alerts` is an older demo schema and is not used by the in-app reminder feature above,
which uses `public.reminders` and `public.dogreminder`.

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

## Updating user details

The menu item "עדכון פרטי משתמש" opens a dialog (`#user-update-dialog` in `app.html`, code in `app.js`).
`GET /api/me` returns the signed-in user's `name`, `email` and `phone`; `PUT /api/me` saves them. The
fields use the same rules as signup (name without spaces, valid email, mobile phone `05xxxxxxxx`).
Changing the email or setting a new password also needs `currentPassword`, otherwise the answer is 403. A
new password logs out the user's other sessions (the current one stays). An email or phone that belongs to
another user gives 409. No database schema change: the columns of `public.users` are updated.
Tests: `tests/api/update-user.test.js`.
