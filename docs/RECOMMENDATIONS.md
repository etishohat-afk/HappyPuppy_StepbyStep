# Recommendations: food, daily activity and training

All texts and demo rows are mock data for a course project.

## Food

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
