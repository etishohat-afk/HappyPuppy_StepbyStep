# Food and activity recommendations

Recommendations depend on three **age levels** (1 puppy, 2 adult, 3 senior) and
three **weight levels** (1 underweight, 2 normal, 3 overweight). There are no
separate `age` or `weight` tables; the levels are defined per breed.

| Table / view          | Purpose |
|-----------------------|---------|
| `dogsparams`          | One row per breed/sub-type. Holds the age boundaries (`doprm_puppytomonths`, `doprm_adulttomonths`, in months) and the normal weight range for each age level (`doprm_puppy_*`, `doprm_adult_*`, `doprm_senior_*`). Below the range = underweight, above = overweight. |
| `foodrecommendation`  | The 9 food texts, one per (`forec_agelevel`, `forec_weightlevel`). Shared by all breeds. |
| `planrecommendation`  | The 9 activity-plan texts, one per (`plan_agelevel`, `plan_activitylevel`). |
| `dogstatus` (view)    | Per dog: age in months, age level and weight level, worked out from `dog_birthdate`, `dog_weight` and the dog's breed. Nothing is stored, so it stays correct when the weight changes. |
| `specialconditions`   | **Future work, commented out** in `database_backup.sql` (not created): special conditions with their diet/activity advice. The foreign keys that point at it are commented out too. |

All values are mock data for a course project: the puppy range is 30%-70% of the
adult range, the senior range is 90%-105% of the adult range, and larger breeds
become senior earlier (84 months for large, 96 for medium, 108 for small). The
texts are general placeholders. All of these can be replaced in `database_backup.sql`.
