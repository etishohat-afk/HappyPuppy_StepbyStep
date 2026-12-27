-- ============================================================
-- demo_data_statistics.sql
-- נתוני דמו להרחבת בסיס הנתונים לצורך גרפים וסטטיסטיקות ב-Tableau
--
-- הרץ קובץ זה לאחר database_backup.sql, על אותו DB.
-- הקובץ מוסיף שורות בלבד — אינו משנה טבלאות קיימות.
--
-- נתונים חדשים:
--   1. dogs           — 7 כלבים נוספים (סה"כ 8 כלבים ב-DB)
--   2. dogweightlog   — 8 מדידות לכל כלב חדש על פני 3.5 חודשים
--   3. dogactivitylog — יומן פעילות Nov 20 – Dec 15 לכלבים 2–8
--   4. dogmedications — 3 תרופות חדשות לכלבים עם צרכים רפואיים
--   5. dogmedicationlog — יומן מתן תרופות לתרופות החדשות
--   6. dogaccess      — 5 קשרי שיתוף (coowner / sitter)
--   7. userconsent    — הסכמות למשתמשים רועי ואתי
-- ============================================================

-- ----------------------------------------------------------------
-- 1. כלבים נוספים (dogs)
--    7 כלבים עם מגוון גזעים, גדלים, גילאים, מגדר, רמת פעילות
--    וסטטוסים שונים — לאפשר גרפים דמוגרפיים משמעותיים.
--
--    dog_type ← doprm_id מ-dogsparams (כל הגזעים קיימים):
--      5  = שנאוצר ננסי  (קטן)
--      9  = תחש סטנדרטי  (בינוני)
--     10  = צ'יוואווה קצר שיער (זעיר)
--     13  = ביגל 13-15 אינץ (בינוני)
--     17  = לברדור רטריבר (גדול)
--     18  = גולדן רטריבר  (גדול)
--     19  = רועה גרמני פרווה קצרה (גדול)
-- ----------------------------------------------------------------
INSERT INTO public.dogs (
    dog_id, dog_owner, dog_name, dog_type, dog_weight, dog_birthdate,
    dog_isfirst, dog_isspecialneeds, dog_isactive,
    dog_updatedt, dog_updatedby, dog_activitylevel, dog_ismale, dog_isspayed
) VALUES
    -- ביגל, רועי, נקבה, לא מסורסת, 2.5 שנים, פעילות גבוהה, לא כלב ראשון
    (2, 2, 'לולה',  13, 10.50, '2024-06-01', 0, 0, 1, '2026-09-01 10:00', 2, 3, 0, 0),

    -- גולדן רטריבר, שני, נקבה, מסורסת, 4 שנים, פעילות בינונית, כלב ראשון
    (3, 1, 'מאיה',  18, 27.50, '2022-03-15', 1, 0, 1, '2026-09-01 10:00', 1, 2, 0, 1),

    -- צ'יוואווה, אתי, נקבה, מסורסת, 8 שנים (מבוגרת), פעילות נמוכה, לא כלב ראשון
    (4, 3, 'צ''ילי', 10,  2.40, '2018-07-20', 0, 0, 1, '2026-09-01 10:00', 3, 1, 0, 1),

    -- לברדור, רועי, זכר, לא מסורס, גור 14 חודשים, פעילות גבוהה, כלב ראשון
    (5, 2, 'מקס',   17, 22.00, '2025-10-01', 1, 0, 1, '2026-09-01 10:00', 2, 3, 1, 0),

    -- שנאוצר ננסי, אתי, זכר, מסורס, 5 שנים, פעילות בינונית, לא כלב ראשון, צרכים מיוחדים
    (6, 3, 'פאצ''',   5,  6.80, '2021-05-12', 0, 1, 1, '2026-09-01 10:00', 3, 2, 1, 1),

    -- רועה גרמני, שני, זכר, לא מסורס, 2 שנים, פעילות גבוהה, לא כלב ראשון
    (7, 1, 'רקס',   19, 31.00, '2024-01-10', 0, 0, 1, '2026-09-01 10:00', 1, 3, 1, 0),

    -- תחש סטנדרטי, אתי, נקבה, לא מסורסת, 9 שנים (זקנה), פעילות נמוכה, כלב ראשון, צרכים מיוחדים
    (8, 3, 'נאלה',    9, 11.20, '2017-04-10', 1, 1, 1, '2026-09-01 10:00', 3, 1, 0, 0);

-- עדכון ה-sequence כדי שהמשך הרצת האפליקציה לא יתנגש
SELECT setval('public.dogs_dog_id_seq', 8);


-- ----------------------------------------------------------------
-- 2. היסטוריית משקל (dogweightlog) — 8 מדידות לכל כלב חדש
--    מדידות דו-שבועיות Sep 1 – Dec 15, 2026.
--    כל כלב מציג מגמה שונה (ירידה, עלייה, יציבות, גדילה).
-- ----------------------------------------------------------------

-- לולה (ביגל, dog 2) — משקל יציב, טווח נורמלי לגזע (9–15 ק"ג)
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (2, 10.80, '2026-09-01 09:00'), (2, 10.70, '2026-09-15 09:00'),
    (2, 10.60, '2026-10-01 09:00'), (2, 10.60, '2026-10-15 09:00'),
    (2, 10.50, '2026-11-01 09:00'), (2, 10.50, '2026-11-15 09:00'),
    (2, 10.50, '2026-12-01 09:00'), (2, 10.60, '2026-12-15 09:00');

-- מאיה (גולדן רטריבר, dog 3) — ירידה בריאה במשקל לאחר תזונה מותאמת
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (3, 30.00, '2026-09-01 09:00'), (3, 29.50, '2026-09-15 09:00'),
    (3, 29.00, '2026-10-01 09:00'), (3, 28.50, '2026-10-15 09:00'),
    (3, 28.20, '2026-11-01 09:00'), (3, 27.80, '2026-11-15 09:00'),
    (3, 27.50, '2026-12-01 09:00'), (3, 27.50, '2026-12-15 09:00');

-- צ'ילי (צ'יוואווה, dog 4) — עלייה קלה במשקל (נגד המגמה הרצויה)
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (4, 2.10, '2026-09-01 09:00'), (4, 2.15, '2026-09-15 09:00'),
    (4, 2.20, '2026-10-01 09:00'), (4, 2.25, '2026-10-15 09:00'),
    (4, 2.30, '2026-11-01 09:00'), (4, 2.35, '2026-11-15 09:00'),
    (4, 2.40, '2026-12-01 09:00'), (4, 2.40, '2026-12-15 09:00');

-- מקס (לברדור גור, dog 5) — גדילה מהירה כצפוי בגור
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (5, 14.00, '2026-09-01 09:00'), (5, 15.50, '2026-09-15 09:00'),
    (5, 17.00, '2026-10-01 09:00'), (5, 18.50, '2026-10-15 09:00'),
    (5, 19.80, '2026-11-01 09:00'), (5, 21.00, '2026-11-15 09:00'),
    (5, 22.00, '2026-12-01 09:00'), (5, 23.00, '2026-12-15 09:00');

-- פאצ' (שנאוצר ננסי, dog 6) — ירידה עדינה עם תרופות (Metacam)
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (6, 7.00, '2026-09-01 09:00'), (6, 6.95, '2026-09-15 09:00'),
    (6, 6.90, '2026-10-01 09:00'), (6, 6.90, '2026-10-15 09:00'),
    (6, 6.85, '2026-11-01 09:00'), (6, 6.80, '2026-11-15 09:00'),
    (6, 6.80, '2026-12-01 09:00'), (6, 6.80, '2026-12-15 09:00');

-- רקס (רועה גרמני, dog 7) — גדילה עדינה (עדיין צעיר, 23–24 חודשים)
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (7, 29.00, '2026-09-01 09:00'), (7, 29.50, '2026-09-15 09:00'),
    (7, 30.00, '2026-10-01 09:00'), (7, 30.50, '2026-10-15 09:00'),
    (7, 30.80, '2026-11-01 09:00'), (7, 31.00, '2026-11-15 09:00'),
    (7, 31.00, '2026-12-01 09:00'), (7, 31.00, '2026-12-15 09:00');

-- נאלה (תחש, dog 8) — יציבות עם עלייה זעירה (גיל מבוגר)
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (8, 11.00, '2026-09-01 09:00'), (8, 11.00, '2026-09-15 09:00'),
    (8, 11.10, '2026-10-01 09:00'), (8, 11.10, '2026-10-15 09:00'),
    (8, 11.15, '2026-11-01 09:00'), (8, 11.20, '2026-11-15 09:00'),
    (8, 11.20, '2026-12-01 09:00'), (8, 11.20, '2026-12-15 09:00');


-- ----------------------------------------------------------------
-- 3. יומן פעילות (dogactivitylog) — Nov 20 – Dec 15, 2026
--    לכלבים 2–8. מכסה את 6 סוגי הפעילות בתדירויות שונות
--    לפי רמת הפעילות של כל כלב.
-- ----------------------------------------------------------------

-- האכלה: 2 פעמים ביום לכל הכלבים החדשים
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
SELECT d.dog_id, t.acttype_id,
       dt + make_interval(hours => 8),
       NULL, 1
FROM generate_series('2026-11-20'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS dt
CROSS JOIN (SELECT dog_id FROM public.dogs WHERE dog_id BETWEEN 2 AND 8) AS d
JOIN public.activitytype t ON t.acttype_name = 'האכלה'
UNION ALL
SELECT d.dog_id, t.acttype_id,
       dt + make_interval(hours => 19),
       NULL, 1
FROM generate_series('2026-11-20'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS dt
CROSS JOIN (SELECT dog_id FROM public.dogs WHERE dog_id BETWEEN 2 AND 8) AS d
JOIN public.activitytype t ON t.acttype_name = 'האכלה';

-- הליכה יומית: כלבים פעילים (2,3,5,7) בכל יום; כלבים נמוכי פעילות (4,6,8) כל יומיים.
-- כמה דילוגים מסומנים כ-completed=0.
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
SELECT d.dog_id, t.acttype_id,
       dt + make_interval(hours => 17),
       CASE WHEN extract(day FROM dt)::int % 7 = 0
            THEN 'גשם — דילגנו על הטיול' END,
       CASE WHEN extract(day FROM dt)::int % 7 = 0 THEN 0 ELSE 1 END
FROM generate_series('2026-11-20'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS dt
CROSS JOIN (SELECT dog_id FROM public.dogs WHERE dog_id IN (2,3,5,7)) AS d
JOIN public.activitytype t ON t.acttype_name = 'הליכה'
UNION ALL
-- כלבים נמוכי פעילות — הליכה כל יומיים (ימים זוגיים בחודש)
SELECT d.dog_id, t.acttype_id,
       dt + make_interval(hours => 17),
       NULL,
       CASE WHEN extract(day FROM dt)::int % 11 = 0 THEN 0 ELSE 1 END
FROM generate_series('2026-11-20'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS dt
CROSS JOIN (SELECT dog_id FROM public.dogs WHERE dog_id IN (4,6,8)) AS d
JOIN public.activitytype t ON t.acttype_name = 'הליכה'
WHERE extract(day FROM dt)::int % 2 = 0;

-- משחק: שני/רביעי/שישי לכלבים צעירים ופעילים (2,5,7)
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
SELECT d.dog_id, t.acttype_id,
       dt + make_interval(hours => 11),
       NULL, 1
FROM generate_series('2026-11-20'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS dt
CROSS JOIN (SELECT dog_id FROM public.dogs WHERE dog_id IN (2,5,7)) AS d
JOIN public.activitytype t ON t.acttype_name = 'משחק'
WHERE extract(dow FROM dt)::int IN (1,3,5);

-- אימון: שלישי/חמישי לכלבים שמתאמנים (2,7)
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
SELECT d.dog_id, t.acttype_id,
       dt + make_interval(hours => 10),
       NULL, 1
FROM generate_series('2026-11-20'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS dt
CROSS JOIN (SELECT dog_id FROM public.dogs WHERE dog_id IN (2,7)) AS d
JOIN public.activitytype t ON t.acttype_name = 'אימון'
WHERE extract(dow FROM dt)::int IN (2,4);

-- טיפול: ביקור אחד אצל הווטרינר לכל כלב חדש (תאריכים שונים)
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
VALUES
    (2, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='טיפול'), '2026-11-22 10:00', 'בדיקה שגרתית', 1),
    (3, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='טיפול'), '2026-11-24 10:00', 'בדיקה שגרתית', 1),
    (4, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='טיפול'), '2026-11-26 10:00', 'בדיקה שגרתית', 1),
    (5, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='טיפול'), '2026-11-28 10:00', 'בדיקה שגרתית', 1),
    (6, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='טיפול'), '2026-11-30 10:00', 'בדיקה מפרקים', 1),
    (7, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='טיפול'), '2026-12-02 10:00', 'בדיקה שגרתית', 1),
    (8, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='טיפול'), '2026-12-04 10:00', 'בדיקה לכלבה מבוגרת', 1);

-- חיסון: חלק מהכלבים קיבלו חיסון שנתי
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
VALUES
    (2, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='חיסון'), '2026-11-22 11:00', 'חיסון שנתי', 1),
    (4, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='חיסון'), '2026-11-26 11:00', 'חיסון שנתי', 1),
    (6, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='חיסון'), '2026-11-30 11:00', 'חיסון שנתי', 1),
    (8, (SELECT acttype_id FROM public.activitytype WHERE acttype_name='חיסון'), '2026-12-04 11:00', 'חיסון שנתי', 1);


-- ----------------------------------------------------------------
-- 4. תרופות חדשות (dogmedications)
-- ----------------------------------------------------------------
INSERT INTO public.dogmedications (
    dogmed_id, dogmed_dogid, dogmed_medication, dogmed_frequency,
    dogmed_updatedt, dogmed_dosage, dogmed_unit, dogmed_notes,
    dogmed_startdt, dogmed_enddt
) VALUES
    -- מאיה (גולדן, dog 3): Nexgard — מניעת פרעושים ופרקים, חודשי
    (2, 3, 'Nexgard',       1, '2026-09-01 09:00', 1, 'טבלייה', 'מניעת פרעושים ופרקים',  '2026-09-01', NULL),

    -- פאצ' (שנאוצר מיוחד, dog 6): Metacam — נוגד דלקת לכאבי מפרקים, יומי
    (3, 6, 'Metacam',       1, '2026-10-01 09:00', 1, 'מ"ל',    'כאבי מפרקים — צרכים מיוחדים', '2026-10-01', NULL),

    -- נאלה (תחש זקנה, dog 8): Senior Vitals — ויטמינים לכלבים מבוגרים, יומי
    (4, 8, 'Senior Vitals', 1, '2026-09-15 09:00', 2, 'טבלייה', 'תמיכה לכלבים מבוגרים',  '2026-09-15', NULL);

SELECT setval('public.dogmedications_dogmed_id_seq', 4);


-- ----------------------------------------------------------------
-- 5. יומן מתן תרופות (dogmedicationlog)
-- ----------------------------------------------------------------

-- מאיה: Nexgard — מנה חודשית בתחילת כל חודש
INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt, medlog_notes) VALUES
    (2, '2026-09-01 09:00', NULL),
    (2, '2026-10-01 09:00', NULL),
    (2, '2026-11-01 09:00', NULL),
    (2, '2026-12-01 09:00', NULL);

-- פאצ': Metacam — מנה יומית Oct 1 – Dec 15 (עם ~10% דילוגים)
INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt, medlog_notes)
SELECT 3, d, NULL
FROM generate_series('2026-10-01'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS d
WHERE (extract(day FROM d)::int + extract(month FROM d)::int) % 10 <> 0;

-- נאלה: Senior Vitals — מנה יומית Sep 15 – Dec 15 (עם ~8% דילוגים)
INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt, medlog_notes)
SELECT 4, d, NULL
FROM generate_series('2026-09-15'::timestamp, '2026-12-15'::timestamp, interval '1 day') AS d
WHERE (extract(day FROM d)::int + extract(month FROM d)::int) % 13 <> 0;


-- ----------------------------------------------------------------
-- 6. שיתוף כלבים (dogaccess)
--    dogacc_id נוצר אוטומטית (IDENTITY).
--    אין לחזור על אותה combination של (dogacc_dogid, dogacc_userid).
-- ----------------------------------------------------------------
INSERT INTO public.dogaccess (dogacc_dogid, dogacc_userid, dogacc_role, dogacc_createdt) VALUES
    (1, 2, 'sitter',  '2026-10-01 09:00'),  -- פוף (שני): רועי כמטפל
    (2, 1, 'coowner', '2026-10-05 09:00'),  -- לולה (רועי): שני כשותפה
    (3, 2, 'sitter',  '2026-11-01 09:00'),  -- מאיה (שני): רועי כמטפל
    (5, 3, 'coowner', '2026-11-10 09:00'),  -- מקס (רועי): אתי כשותפה
    (7, 3, 'sitter',  '2026-11-20 09:00');  -- רקס (שני): אתי כמטפלת


-- ----------------------------------------------------------------
-- 7. הסכמות משתמשים נוספות (userconsent)
--    משתמש 1 (שני) כבר קיים; מוסיפים רועי ואתי.
-- ----------------------------------------------------------------
INSERT INTO public.userconsent (cns_userid, cns_type, cns_granted, cns_version, cns_dt) VALUES
    (2, 'marketing', 0, 'v1',    '2026-09-01 10:00'),   -- רועי — סירב לשיווק
    (2, 'ai_usage',  1, 'ai-v1', '2026-09-01 10:05'),   -- רועי — הסכים לצ'אטבוט
    (3, 'marketing', 1, 'v1',    '2026-09-05 11:00'),   -- אתי — הסכימה לשיווק
    (3, 'ai_usage',  1, 'ai-v1', '2026-09-05 11:10');   -- אתי — הסכימה לצ'אטבוט


-- ============================================================
-- סיכום הנתונים שנוספו:
--   dogs           +7  (סה"כ 8)
--   dogweightlog   +56 מדידות (סה"כ ~67)
--   dogactivitylog +~350 רשומות — האכלה, הליכה, משחק, אימון, טיפול, חיסון
--   dogmedications +3  (סה"כ 4)
--   dogmedicationlog +~160 מנות
--   dogaccess      +5  (היה 0)
--   userconsent    +4  (סה"כ 6)
-- ============================================================