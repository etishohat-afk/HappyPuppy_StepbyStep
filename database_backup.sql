-- HappyPuppy full database for Neon (SQL Editor).
-- Generated from database_backup.sql: COPY blocks converted to INSERTs,
-- psql-only lines removed, Hebrew text repaired (was saved in the wrong encoding).
-- Run on an EMPTY database.
-- Includes the former migration 001: fixed foreign keys, weight history,
-- activity log, medication details, dog activity level and consent records.

--
-- PostgreSQL database dump
--


-- Dumped from database version 18.7 (3190d2f)
-- Dumped by pg_dump version 18.7 (Debian 18.7-1.pgdg13+5)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: special_condition_category; Type: TYPE; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- CREATE TYPE public.special_condition_category AS ENUM (
--     'תזונתי',
--     'רפואי'
-- );


SET default_tablespace = '';

SET default_table_access_method = heap;


--
-- Name: app_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_sessions (
    token_hash text NOT NULL,
    user_id integer NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX app_sessions_user_id_idx ON public.app_sessions (user_id);
CREATE INDEX app_sessions_expires_at_idx ON public.app_sessions (expires_at);


--
-- Name: password_resets; Type: TABLE; Schema: public; Owner: -
--
-- "Forgot my password" links. Only the SHA-256 hash of the token is stored (like app_sessions).
-- A token works once (used_at) and only until expires_at.

CREATE TABLE public.password_resets (
    token_hash text NOT NULL,
    user_id integer NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX password_resets_user_id_idx ON public.password_resets (user_id);


--
-- Name: dogmedications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dogmedications (
    dogmed_id integer NOT NULL,
    dogmed_dogid integer NOT NULL,
    dogmed_medication character varying(100),
    dogmed_frequency integer,
    dogmed_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    dogmed_dosage integer,
    dogmed_unit character varying(20),
    dogmed_notes text,
    dogmed_startdt date,
    dogmed_enddt date,
    CONSTRAINT dogmedications_dogmed_dosage_check CHECK ((dogmed_dosage > 0)),
    CONSTRAINT dogmedications_dates_check CHECK (((dogmed_enddt IS NULL) OR (dogmed_startdt IS NULL) OR (dogmed_enddt >= dogmed_startdt)))
);

CREATE INDEX dogmedications_dog_idx ON public.dogmedications (dogmed_dogid);


--
-- Name: dogmedications_dogmed_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.dogmedications_dogmed_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: dogmedications_dogmed_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.dogmedications_dogmed_id_seq OWNED BY public.dogmedications.dogmed_id;


--
-- Name: dogs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dogs (
    dog_id integer NOT NULL,
    dog_owner integer NOT NULL,
    dog_name character varying(15) NOT NULL,
    dog_type integer NOT NULL,
    dog_weight numeric(4,2) NOT NULL,
    dog_birthdate date NOT NULL,
    dog_isfirst smallint NOT NULL,
    dog_isspecialneeds smallint NOT NULL,
    dog_isactive smallint NOT NULL,
    dog_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    dog_updatedby integer,
    dog_activitylevel smallint NOT NULL,
    -- dog_ismale: 1 = male, 0 = female. dog_isspayed: 1 = spayed/neutered, 0 = not.
    dog_ismale smallint NOT NULL,
    dog_isspayed smallint NOT NULL,
    CONSTRAINT dogs_dog_activitylevel_check CHECK (((dog_activitylevel >= 1) AND (dog_activitylevel <= 3))),
    CONSTRAINT dogs_dog_isactive_check CHECK ((dog_isactive = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_isfirst_check CHECK ((dog_isfirst = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_isspecialneeds_check CHECK ((dog_isspecialneeds = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_ismale_check CHECK ((dog_ismale = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_isspayed_check CHECK ((dog_isspayed = ANY (ARRAY[0, 1])))
);

CREATE INDEX dogs_owner_idx ON public.dogs (dog_owner);
CREATE INDEX dogs_type_idx ON public.dogs (dog_type);


--
-- Name: dogs_dog_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.dogs_dog_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: dogs_dog_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.dogs_dog_id_seq OWNED BY public.dogs.dog_id;


--
-- Name: dogsparams; Type: TABLE; Schema: public; Owner: -
--

-- One row per breed/sub-type. Besides the breed itself it holds the level boundaries
-- used for the food and activity recommendations (the same for the whole breed):
--   age levels   1 = puppy, 2 = adult, 3 = senior (boundaries in months of age)
--   weight levels 1 = underweight, 2 = normal, 3 = overweight (per age level)
-- A dog of age level L is underweight below doprm_<L>_weightfrom, normal from it up to
-- doprm_<L>_weightto, and overweight above doprm_<L>_weightto.
-- Course-project mock data (not exact): puppy range = 30% to 70% of the adult range,
-- senior range = 90% to 105% of the adult range, and larger breeds become senior earlier.
CREATE TABLE public.dogsparams (
    doprm_id integer NOT NULL,
    doprm_type character varying(50) NOT NULL,
    doprm_subtype character varying(50),
    doprm_size character varying(20),
    doprm_puppytomonths smallint DEFAULT 17 NOT NULL,
    doprm_adulttomonths smallint DEFAULT 96 NOT NULL,
    doprm_puppy_weightfrom numeric(4,2) NOT NULL,
    doprm_puppy_weightto numeric(4,2) NOT NULL,
    doprm_adult_weightfrom numeric(4,2) NOT NULL,
    doprm_adult_weightto numeric(4,2) NOT NULL,
    doprm_senior_weightfrom numeric(4,2) NOT NULL,
    doprm_senior_weightto numeric(4,2) NOT NULL,
    CONSTRAINT dogsparams_age_check CHECK (doprm_puppytomonths > 0 AND doprm_puppytomonths < doprm_adulttomonths),
    CONSTRAINT dogsparams_puppy_weight_check CHECK (doprm_puppy_weightfrom > 0 AND doprm_puppy_weightfrom < doprm_puppy_weightto),
    CONSTRAINT dogsparams_adult_weight_check CHECK (doprm_adult_weightfrom > 0 AND doprm_adult_weightfrom < doprm_adult_weightto),
    CONSTRAINT dogsparams_senior_weight_check CHECK (doprm_senior_weightfrom > 0 AND doprm_senior_weightfrom < doprm_senior_weightto)
);


--
-- Name: dogsparams_doprm_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.dogsparams_doprm_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: dogsparams_doprm_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.dogsparams_doprm_id_seq OWNED BY public.dogsparams.doprm_id;


--
-- Name: dogspecialneeds; Type: TABLE; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- CREATE TABLE public.dogspecialneeds (
--     dogspneed_id integer NOT NULL,
--     dogspneed_dogid integer NOT NULL,
--     dogspneed_conditionid integer NOT NULL,
--     dogspneed_dignsdt timestamp without time zone,
--     dogspneed_updatedt timestamp without time zone DEFAULT now() NOT NULL
-- );

-- CREATE INDEX dogspecialneeds_condition_idx ON public.dogspecialneeds (dogspneed_conditionid);


--
-- Name: dogspecialneeds_dogspneed_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- CREATE SEQUENCE public.dogspecialneeds_dogspneed_id_seq
--     AS integer
--     START WITH 1
--     INCREMENT BY 1
--     NO MINVALUE
--     NO MAXVALUE
--     CACHE 1;


--
-- Name: dogspecialneeds_dogspneed_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER SEQUENCE public.dogspecialneeds_dogspneed_id_seq OWNED BY public.dogspecialneeds.dogspneed_id;


--
-- Name: objects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.objects (
    obj_id integer NOT NULL,
    obj_name_heb character varying(30) NOT NULL,
    obj_name_eng character varying(30) NOT NULL,
    obj_desc character varying(50) NOT NULL,
    obj_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: objects_obj_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.objects_obj_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: objects_obj_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.objects_obj_id_seq OWNED BY public.objects.obj_id;


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permissions (
    per_id integer NOT NULL,
    per_name character varying(30) NOT NULL,
    per_objtype integer NOT NULL,
    per_mandatory smallint,
    per_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX permissions_objtype_idx ON public.permissions (per_objtype);


--
-- Name: permissions_per_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.permissions_per_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: permissions_per_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.permissions_per_id_seq OWNED BY public.permissions.per_id;


--
-- Name: person; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.person (
    prs_id integer NOT NULL,
    prs_name character varying(10) NOT NULL,
    prs_description character varying(30) NOT NULL,
    prs_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: person_prs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.person_prs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: person_prs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.person_prs_id_seq OWNED BY public.person.prs_id;


--
-- Name: profile; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile (
    prf_id integer NOT NULL,
    prf_name character varying(10) NOT NULL,
    prf_desc character varying(30) NOT NULL,
    prf_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: profile_prf_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.profile_prf_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: profile_prf_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.profile_prf_id_seq OWNED BY public.profile.prf_id;


--
-- Name: profilepermissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profilepermissions (
    prp_id integer NOT NULL,
    prp_profile integer NOT NULL,
    prp_permission integer NOT NULL,
    prp_type smallint NOT NULL,
    prp_active smallint NOT NULL,
    prp_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT profilepermissions_prp_active_check CHECK ((prp_active = ANY (ARRAY[0, 1]))),
    CONSTRAINT profilepermissions_prp_type_check CHECK ((prp_type = ANY (ARRAY[0, 1])))
);

CREATE INDEX profilepermissions_permission_idx ON public.profilepermissions (prp_permission);


--
-- Name: profilepermissions_prp_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.profilepermissions_prp_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: profilepermissions_prp_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.profilepermissions_prp_id_seq OWNED BY public.profilepermissions.prp_id;


--
-- Name: specialconditions; Type: TABLE; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- NOTE (future work): special-condition recommendations are not used by the
-- app yet and are not part of the class presentation. They were merged into this
-- one table (they used to be in conditionrecommendations and dogrecommendation).
-- spcon_dietaryrestriction / spcon_activityrestriction: general advice for a condition.
-- dogspecialneeds (which dog has which condition) is commented out with it, and the column
-- dogmedications.dogmed_conditionid was removed. Add both back when this feature is built.
-- CREATE TABLE public.specialconditions (
--     spcon_id integer NOT NULL,
--     spcon_name character varying(50) NOT NULL,
--     spcon_category public.special_condition_category NOT NULL,
--     spcon_updatedt timestamp without time zone DEFAULT now() NOT NULL,
--     spcon_dietaryrestriction character varying(200),
--     spcon_activityrestriction text
-- );


--
-- Name: specialconditions_spcon_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- CREATE SEQUENCE public.specialconditions_spcon_id_seq
--     AS integer
--     START WITH 1
--     INCREMENT BY 1
--     NO MINVALUE
--     NO MAXVALUE
--     CACHE 1;


--
-- Name: specialconditions_spcon_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER SEQUENCE public.specialconditions_spcon_id_seq OWNED BY public.specialconditions.spcon_id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    user_id integer NOT NULL,
    user_name character varying(50) NOT NULL,
    user_phone character varying(10) NOT NULL,
    user_email character varying(50) NOT NULL,
    user_profile integer DEFAULT 2 NOT NULL,
    user_person integer DEFAULT 3 NOT NULL,
    user_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    user_password_hash character varying(128),
    user_password_salt character varying(64)
);

CREATE INDEX users_person_idx ON public.users (user_person);
CREATE INDEX users_profile_idx ON public.users (user_profile);


--
-- Name: users_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_user_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_user_id_seq OWNED BY public.users.user_id;


--
-- Name: activitytype; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activitytype (
    acttype_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    acttype_name character varying(30) NOT NULL UNIQUE,
    acttype_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reminders (
    reminder_id integer GENERATED BY DEFAULT AS IDENTITY,
    reminder_name character varying(30) NOT NULL,
    reminder_description text NOT NULL
);


--
-- Name: dogactivitylog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dogactivitylog (
    actlog_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    actlog_dogid integer NOT NULL,
    actlog_type integer NOT NULL,
    actlog_date timestamp without time zone DEFAULT now() NOT NULL,
    actlog_notes text,
    actlog_completed smallint DEFAULT 1 NOT NULL,
    actlog_dailyid integer,
    actlog_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT dogactivitylog_actlog_completed_check CHECK ((actlog_completed = ANY (ARRAY[0, 1])))
);

CREATE INDEX dogactivitylog_dog_date_idx ON public.dogactivitylog (actlog_dogid, actlog_date);
CREATE INDEX dogactivitylog_type_idx ON public.dogactivitylog (actlog_type);


--
-- Name: dogmedicationlog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dogmedicationlog (
    medlog_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    medlog_medid integer NOT NULL,
    medlog_givendt timestamp without time zone DEFAULT now() NOT NULL,
    medlog_notes text,
    medlog_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX dogmedicationlog_med_date_idx ON public.dogmedicationlog (medlog_medid, medlog_givendt);


--
-- Name: dogweightlog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dogweightlog (
    wl_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    wl_dogid integer NOT NULL,
    wl_weight numeric(5,2) NOT NULL,
    wl_date timestamp without time zone DEFAULT now() NOT NULL,
    wl_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT dogweightlog_wl_weight_check CHECK ((wl_weight > (0)::numeric))
);

CREATE INDEX dogweightlog_dog_date_idx ON public.dogweightlog (wl_dogid, wl_date);


--
-- Name: dogaccess; Type: TABLE; Schema: public; Owner: -
--

-- Dog sharing: the owner of a dog (dogs.dog_owner) can give other registered users access to it.
-- One row = one person who may use the dog besides the owner. The owner has no row here.
--   dogacc_role: the access level.
--     'coowner' = a second owner. Can do everything the owner can: edit the dog, share it, remove
--                 sitters. Nobody can remove another owner: an owner can only give up their own
--                 ownership, and only if the dog keeps at least one other owner (the backend
--                 enforces it; when dog_owner leaves, the oldest co-owner becomes dog_owner).
--     'sitter'  = can see everything about the dog (plan, daily checklist, journal) and tick the
--                 daily checklist, and nothing else: no profile edit, no sharing.
--                 To add a level, add its code to the CHECK below and handle it in backend/server.js.
-- A user can have a dog shared with them only once. The backend also makes sure the same user is
-- never both dogs.dog_owner and a row here (it compares with another table, so no constraint).
-- Rows disappear automatically when the dog or the shared user is deleted.
CREATE TABLE public.dogaccess (
    dogacc_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    dogacc_dogid integer NOT NULL,
    dogacc_userid integer NOT NULL,
    dogacc_role character varying(10) DEFAULT 'sitter' NOT NULL,
    dogacc_createdt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT dogaccess_dogacc_role_check CHECK ((dogacc_role = ANY (ARRAY['coowner', 'sitter']))),
    CONSTRAINT dogaccess_dog_user_key UNIQUE (dogacc_dogid, dogacc_userid)
);

CREATE INDEX dogaccess_user_idx ON public.dogaccess (dogacc_userid);


--
-- Name: consenttype; Type: TABLE; Schema: public; Owner: -
--

-- The closed list of consent types a user can agree to. userconsent.cns_type must be one of
-- these codes. To allow a new consent type, add a row here.
CREATE TABLE public.consenttype (
    ctype_code character varying(30) PRIMARY KEY,
    ctype_description text NOT NULL,
    ctype_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: userconsent; Type: TABLE; Schema: public; Owner: -
--

-- One row per consent decision. A new row is added each time a user grants or
-- withdraws a consent; the latest row per user and type is the current state.
-- Only optional consents are stored here. Accepting the privacy policy is mandatory
-- for registration, so it is not recorded.
--   marketing: the optional signup checkbox (marketing messages).
--   ai_usage:  sending the user's chatbot questions to the AI provider (OpenAI). Asked once, the
--              first time the user opens the AI chat; the app skips the question if it is granted.
CREATE TABLE public.userconsent (
    cns_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cns_userid integer NOT NULL,
    cns_type character varying(30) NOT NULL,
    cns_granted smallint NOT NULL,
    cns_version character varying(20) NOT NULL,
    cns_dt timestamp without time zone DEFAULT now() NOT NULL,
    cns_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT userconsent_cns_granted_check CHECK ((cns_granted = ANY (ARRAY[0, 1])))
);

CREATE INDEX userconsent_user_type_dt_idx ON public.userconsent (cns_userid, cns_type, cns_dt);


--
-- Name: aiconversation; Type: TABLE; Schema: public; Owner: -
--

-- AI chat: one row per conversation of a user, so the user can go back to old conversations.
-- aic_title is the start of the first question. aic_updatedt moves up on every new message
-- (the newest conversation is listed first). The messages are in aimessage.
CREATE TABLE public.aiconversation (
    aic_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    aic_userid integer NOT NULL,
    aic_title character varying(60) NOT NULL,
    aic_createdt timestamp without time zone DEFAULT now() NOT NULL,
    aic_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX aiconversation_user_updated_idx ON public.aiconversation (aic_userid, aic_updatedt DESC);


--
-- Name: aimessage; Type: TABLE; Schema: public; Owner: -
--

-- The messages of an AI conversation. aimsg_role is who wrote it: 'user' or 'assistant'.
-- Only the last few messages are sent to the AI with each new question (saves tokens).
CREATE TABLE public.aimessage (
    aimsg_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    aimsg_convid integer NOT NULL,
    aimsg_role character varying(10) NOT NULL,
    aimsg_content text NOT NULL,
    aimsg_dt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT aimessage_aimsg_role_check CHECK ((aimsg_role = ANY (ARRAY['user', 'assistant'])))
);

CREATE INDEX aimessage_conv_idx ON public.aimessage (aimsg_convid, aimsg_id);


--
-- Name: dogmedications dogmed_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications ALTER COLUMN dogmed_id SET DEFAULT nextval('public.dogmedications_dogmed_id_seq'::regclass);


--
-- Name: dogs dog_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogs ALTER COLUMN dog_id SET DEFAULT nextval('public.dogs_dog_id_seq'::regclass);


--
-- Name: dogsparams doprm_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogsparams ALTER COLUMN doprm_id SET DEFAULT nextval('public.dogsparams_doprm_id_seq'::regclass);


--
-- Name: dogspecialneeds dogspneed_id; Type: DEFAULT; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER TABLE ONLY public.dogspecialneeds ALTER COLUMN dogspneed_id SET DEFAULT nextval('public.dogspecialneeds_dogspneed_id_seq'::regclass);


--
-- Name: objects obj_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objects ALTER COLUMN obj_id SET DEFAULT nextval('public.objects_obj_id_seq'::regclass);


--
-- Name: permissions per_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions ALTER COLUMN per_id SET DEFAULT nextval('public.permissions_per_id_seq'::regclass);


--
-- Name: person prs_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.person ALTER COLUMN prs_id SET DEFAULT nextval('public.person_prs_id_seq'::regclass);


--
-- Name: profile prf_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile ALTER COLUMN prf_id SET DEFAULT nextval('public.profile_prf_id_seq'::regclass);


--
-- Name: profilepermissions prp_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profilepermissions ALTER COLUMN prp_id SET DEFAULT nextval('public.profilepermissions_prp_id_seq'::regclass);


--
-- Name: specialconditions spcon_id; Type: DEFAULT; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER TABLE ONLY public.specialconditions ALTER COLUMN spcon_id SET DEFAULT nextval('public.specialconditions_spcon_id_seq'::regclass);


--
-- Name: users user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN user_id SET DEFAULT nextval('public.users_user_id_seq'::regclass);


--
-- Data for Name: app_sessions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: dogmedications; Type: TABLE DATA; Schema: public; Owner: -
--

-- 1 row(s) for public.dogmedications
-- Demo-only medication details and note for the course project.
INSERT INTO public.dogmedications (dogmed_id, dogmed_dogid, dogmed_medication, dogmed_frequency, dogmed_updatedt, dogmed_dosage, dogmed_unit, dogmed_notes, dogmed_startdt) VALUES ('1', '1', 'Glucosamine', 4, '2026-11-15 20:02:46.505437', 500, 'גרם', 'הערת הדגמה בלבד', '2026-10-30');


--
-- Data for Name: dogs; Type: TABLE DATA; Schema: public; Owner: -
--

-- 1 row(s) for public.dogs
INSERT INTO public.dogs (dog_id, dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst, dog_isspecialneeds, dog_isactive, dog_updatedt, dog_updatedby, dog_activitylevel, dog_ismale, dog_isspayed) VALUES ('1', '1', 'פוף', '4', '35.00', '2018-01-01', '0', '0', '1', '2026-11-15 20:02:45.370755', '1', '2', '1', '1');


--
-- Data for Name: dogsparams; Type: TABLE DATA; Schema: public; Owner: -
--

-- 22 row(s) for public.dogsparams
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('1', 'פודל', 'טוי', 'זעיר', '15', '108', '0.60', '2.80', '2.00', '4.00', '1.80', '4.20');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('2', 'פודל', 'ננסי', 'קטן', '15', '108', '1.20', '5.60', '4.00', '8.00', '3.60', '8.40');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('3', 'פודל', 'בינוני', 'בינוני', '17', '96', '2.40', '10.50', '8.00', '15.00', '7.20', '15.75');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('4', 'פודל', 'ענק סטנדרטי', 'גדול', '20', '84', '5.40', '22.40', '18.00', '32.00', '16.20', '33.60');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('5', 'שנאוצר', 'ננסי', 'קטן', '15', '108', '1.50', '6.30', '5.00', '9.00', '4.50', '9.45');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('6', 'שנאוצר', 'בינוני', 'בינוני', '17', '96', '4.20', '14.00', '14.00', '20.00', '12.60', '21.00');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('7', 'שנאוצר', 'ענק', 'גדול', '20', '84', '7.50', '32.90', '25.00', '47.00', '22.50', '49.35');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('8', 'תחש', 'ננסי', 'קטן', '15', '108', '1.05', '3.50', '3.50', '5.00', '3.15', '5.25');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('9', 'תחש', 'סטנדרטי', 'בינוני', '17', '96', '2.10', '9.80', '7.00', '14.00', '6.30', '14.70');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('10', 'צ''יוואווה', 'קצר שיער', 'זעיר', '15', '108', '0.45', '2.10', '1.50', '3.00', '1.35', '3.15');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('11', 'צ''יוואווה', 'ארוך שיער', 'זעיר', '15', '108', '0.45', '2.10', '1.50', '3.00', '1.35', '3.15');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('12', 'ביגל', 'קטן עד 13 אינץ', 'קטן', '15', '108', '2.10', '7.70', '7.00', '11.00', '6.30', '11.55');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('13', 'ביגל', '13-15 אינץ', 'בינוני', '17', '96', '2.70', '10.50', '9.00', '15.00', '8.10', '15.75');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('14', 'שפיץ גרמני', 'קטן Klein', 'קטן', '15', '108', '0.90', '3.50', '3.00', '5.00', '2.70', '5.25');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('15', 'שפיץ גרמני', 'בינוני Mittel', 'קטן', '15', '108', '2.10', '7.70', '7.00', '11.00', '6.30', '11.55');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('16', 'שפיץ גרמני', 'גדול Gross', 'בינוני', '17', '96', '4.50', '15.40', '15.00', '22.00', '13.50', '23.10');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('17', 'לברדור רטריבר', 'ללא תת-סוג רשמי', 'גדול', '20', '84', '7.50', '25.20', '25.00', '36.00', '22.50', '37.80');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('18', 'גולדן רטריבר', 'ללא תת-סוג רשמי', 'גדול', '20', '84', '7.50', '23.80', '25.00', '34.00', '22.50', '35.70');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('19', 'רועה גרמני', 'פרווה קצרה רגילה', 'גדול', '20', '84', '6.60', '28.00', '22.00', '40.00', '19.80', '42.00');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('20', 'רועה גרמני', 'פרווה ארוכה', 'גדול', '20', '84', '6.60', '28.00', '22.00', '40.00', '19.80', '42.00');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('21', 'בורדר קולי', 'פרווה חלקה', 'בינוני', '17', '96', '3.60', '14.00', '12.00', '20.00', '10.80', '21.00');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_size, doprm_puppytomonths, doprm_adulttomonths, doprm_puppy_weightfrom, doprm_puppy_weightto, doprm_adult_weightfrom, doprm_adult_weightto, doprm_senior_weightfrom, doprm_senior_weightto) VALUES ('22', 'בורדר קולי', 'פרווה ארוכה', 'בינוני', '17', '96', '3.60', '14.00', '12.00', '20.00', '10.80', '21.00');


--
-- Data for Name: dogspecialneeds; Type: TABLE DATA; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- 2 row(s) for public.dogspecialneeds
-- INSERT INTO public.dogspecialneeds (dogspneed_id, dogspneed_dogid, dogspneed_conditionid, dogspneed_dignsdt, dogspneed_updatedt) VALUES ('1', '1', '3', '2026-10-30 00:00:00', '2026-11-15 20:02:45.54867');
-- INSERT INTO public.dogspecialneeds (dogspneed_id, dogspneed_dogid, dogspneed_conditionid, dogspneed_dignsdt, dogspneed_updatedt) VALUES ('2', '1', '1', '2026-10-31 00:00:00', '2026-11-15 20:02:45.732587');


--
-- Data for Name: objects; Type: TABLE DATA; Schema: public; Owner: -
--

-- 9 row(s) for public.objects
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('1', 'תפריט', 'Menu', 'תפריט', '2026-11-15 19:28:53.177417');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('2', 'מסך', 'Screen', 'מסך', '2026-11-15 19:28:53.35336');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('3', 'תיבת טקסט', 'Text Box', 'קלט קצר וממוקד', '2026-11-15 19:28:53.521148');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('4', 'רשימה', 'Drop Down List', 'רשימה נפתחת', '2026-11-15 19:28:53.690322');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('5', 'כפתור בחירה יחידה', 'Radio Button', 'בחירה יחידה של אפשרות', '2026-11-15 19:28:53.857464');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('6', 'תיבות בחירה מרובה', 'Checkbox Group', 'בחירה מרובה של אפשרויות', '2026-11-15 19:28:54.029391');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('7', 'פקד', 'UI Control', 'כפתור ללחיצה המבצע פעולה', '2026-11-15 19:28:54.201511');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('8', 'תפריט המבורגר', 'Hamburger Menu', 'תפריט צד לבחירת פעולות נוספות', '2026-11-15 19:28:54.376764');
INSERT INTO public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) VALUES ('9', 'תאריך', 'Date', 'הכנסת תאריך מלוח שנה', '2026-11-15 19:28:54.553109');


--
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: -
--

-- 22 row(s) for public.permissions
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('1', 'מסך ראשי', '2', NULL, '2026-11-15 19:48:58.905938');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('2', 'תפריט ראשי', '1', NULL, '2026-11-15 19:48:59.0759');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('3', 'הכנס כאורח', '2', NULL, '2026-11-15 19:48:59.248');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('4', 'הרשם', '2', NULL, '2026-11-15 19:48:59.411183');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('5', 'הכנס לחשבון', '2', NULL, '2026-11-15 19:48:59.585007');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('6', 'אודות', '2', NULL, '2026-11-15 19:49:00.143027');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('7', 'תמיכה', '2', NULL, '2026-11-15 19:49:00.314086');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('8', 'שם משתמש', '3', '1', '2026-11-15 19:49:00.545034');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('10', 'מספר טלפון', '3', '1', '2026-11-15 19:49:00.891017');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('11', 'דואל', '3', '1', '2026-11-15 19:49:01.072085');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('12', 'שם כלב', '3', '1', '2026-11-15 19:49:01.237027');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('13', 'סוג כלב', '4', '1', '2026-11-15 19:49:01.405174');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('14', 'תת סוג הכלב', '4', '1', '2026-11-15 19:49:01.579065');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('15', 'גיל הכלב', '9', '1', '2026-11-15 19:49:01.747932');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('16', 'משקל הכלב', '3', '1', '2026-11-15 19:49:01.915973');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('17', 'כלב ראשון', '5', '1', '2026-11-15 19:49:02.088195');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('18', 'האם רגישויות וצרכים מיוחדים', '5', '1', '2026-11-15 19:49:02.255697');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('19', 'רגישויות וצרכים מיוחדים', '6', '0', '2026-11-15 19:49:02.425578');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('20', 'קבלת הודעות', '5', '1', '2026-11-15 19:49:02.594991');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('21', 'עדכון פרופיל', '2', '0', '2026-11-15 19:49:02.764966');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('22', 'עדכון שם תרופה', '3', '0', '2026-11-15 19:49:02.936856');
INSERT INTO public.permissions (per_id, per_name, per_objtype, per_mandatory, per_updatedt) VALUES ('23', 'עדכון מינון תרופה', '4', '0', '2026-11-15 19:49:03.106629');


--
-- Data for Name: person; Type: TABLE DATA; Schema: public; Owner: -
--

-- 4 row(s) for public.person
INSERT INTO public.person (prs_id, prs_name, prs_description, prs_updatedt) VALUES ('1', 'גור', 'בעלים לגור חדש', '2026-11-15 19:28:52.481397');
INSERT INTO public.person (prs_id, prs_name, prs_description, prs_updatedt) VALUES ('2', 'עסוק', 'בעלים עסוק לכלב', '2026-11-15 19:28:52.667643');
INSERT INTO public.person (prs_id, prs_name, prs_description, prs_updatedt) VALUES ('3', 'מנוסה', 'בעלים מנוסה לכלב', '2026-11-15 19:28:52.841664');
INSERT INTO public.person (prs_id, prs_name, prs_description, prs_updatedt) VALUES ('4', 'מיוחד', 'בעלים של כלב עם צורך מיוחד', '2026-11-15 19:28:53.009245');


--
-- Data for Name: profile; Type: TABLE DATA; Schema: public; Owner: -
--

-- 2 row(s) for public.profile
INSERT INTO public.profile (prf_id, prf_name, prf_desc, prf_updatedt) VALUES ('1', 'חדש', 'משתמש חדש', '2026-11-15 19:28:52.12643');
INSERT INTO public.profile (prf_id, prf_name, prf_desc, prf_updatedt) VALUES ('2', 'רשום', 'משתמש רשום', '2026-11-15 19:28:52.298502');


--
-- Data for Name: profilepermissions; Type: TABLE DATA; Schema: public; Owner: -
--

-- 44 row(s) for public.profilepermissions
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('1', '1', '1', '1', '1', '2026-11-15 19:49:03.276929');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('2', '1', '2', '1', '1', '2026-11-15 19:49:03.446621');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('3', '1', '3', '1', '1', '2026-11-15 19:49:03.616926');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('4', '1', '4', '1', '1', '2026-11-15 19:49:03.787945');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('5', '1', '5', '1', '1', '2026-11-15 19:49:03.957103');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('6', '1', '6', '1', '1', '2026-11-15 19:49:04.127963');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('7', '1', '7', '1', '1', '2026-11-15 19:49:04.304937');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('8', '1', '8', '1', '1', '2026-11-15 19:49:04.476074');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('10', '1', '10', '1', '1', '2026-11-15 19:49:04.819017');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('11', '1', '11', '1', '1', '2026-11-15 19:49:04.990976');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('12', '1', '12', '1', '1', '2026-11-15 19:49:05.164172');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('13', '1', '13', '1', '1', '2026-11-15 19:49:05.332136');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('14', '1', '14', '1', '1', '2026-11-15 19:49:05.5026');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('15', '1', '15', '1', '1', '2026-11-15 19:49:05.672615');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('16', '1', '16', '1', '1', '2026-11-15 19:49:05.838172');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('17', '1', '17', '1', '1', '2026-11-15 19:49:06.009915');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('18', '1', '18', '1', '1', '2026-11-15 19:49:06.186028');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('19', '1', '19', '1', '1', '2026-11-15 19:49:06.351001');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('20', '1', '20', '1', '1', '2026-11-15 19:49:06.521362');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('21', '1', '21', '0', '1', '2026-11-15 19:49:06.691015');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('22', '1', '22', '0', '1', '2026-11-15 19:49:06.862059');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('23', '1', '23', '0', '1', '2026-11-15 19:49:07.027138');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('24', '2', '1', '1', '1', '2026-11-15 19:49:07.195957');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('25', '2', '2', '1', '1', '2026-11-15 19:49:07.362967');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('26', '2', '3', '1', '1', '2026-11-15 19:49:07.531204');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('27', '2', '4', '1', '1', '2026-11-15 19:49:07.705012');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('28', '2', '5', '1', '1', '2026-11-15 19:49:07.873137');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('29', '2', '6', '1', '1', '2026-11-15 19:49:08.044059');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('30', '2', '7', '1', '1', '2026-11-15 19:49:08.212043');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('31', '2', '8', '1', '1', '2026-11-15 19:49:08.387095');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('33', '2', '10', '1', '1', '2026-11-15 19:49:08.733971');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('34', '2', '11', '1', '1', '2026-11-15 19:49:08.901975');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('35', '2', '12', '1', '1', '2026-11-15 19:49:09.073947');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('36', '2', '13', '1', '1', '2026-11-15 19:49:09.244126');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('37', '2', '14', '1', '1', '2026-11-15 19:49:09.412917');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('38', '2', '15', '1', '1', '2026-11-15 19:49:09.585086');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('39', '2', '16', '1', '1', '2026-11-15 19:49:09.75504');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('40', '2', '17', '1', '1', '2026-11-15 19:49:09.926121');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('41', '2', '18', '1', '1', '2026-11-15 19:49:10.099944');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('42', '2', '19', '1', '1', '2026-11-15 19:49:10.264142');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('43', '2', '20', '1', '1', '2026-11-15 19:49:10.433183');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('44', '2', '21', '1', '1', '2026-11-15 19:49:10.602021');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('45', '2', '22', '1', '1', '2026-11-15 19:49:10.777936');
INSERT INTO public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) VALUES ('46', '2', '23', '1', '1', '2026-11-15 19:49:10.946989');


--
-- Data for Name: specialconditions; Type: TABLE DATA; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- 5 row(s) for public.specialconditions
-- INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt, spcon_dietaryrestriction, spcon_activityrestriction) VALUES ('1', 'אלרגיה לעוף', 'תזונתי', '2026-11-15 19:48:57.161997', 'דורש מזון היפואלרגני נטול עוף', NULL);
-- INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt, spcon_dietaryrestriction, spcon_activityrestriction) VALUES ('2', 'רגישות לדגנים Grain Intolerance', 'תזונתי', '2026-11-15 19:48:57.330902', 'דורש פורמולת Grain-Free', NULL);
-- INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt, spcon_dietaryrestriction, spcon_activityrestriction) VALUES ('3', 'שבר באגן או שיקום אורטופדי', 'רפואי', '2026-11-15 19:48:57.503911', 'הוספת תוספי תזונה למפרקים כמו Glucosamine', 'דורש הגבלה בפעילות גופנית והימנעות מקפיצות');
-- INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt, spcon_dietaryrestriction, spcon_activityrestriction) VALUES ('4', 'דלקת פרקים Arthritis Hip Dysplasia', 'רפואי', '2026-11-15 19:48:57.672992', 'מזון עשיר באומגה 3', 'דורש פעילות מותאמת הליכות קצרות');
-- INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt, spcon_dietaryrestriction, spcon_activityrestriction) VALUES ('5', 'סוכרת כלבים Canine Diabetes', 'רפואי', '2026-11-15 19:48:57.840904', 'מחייב הקפדה על שעות האכלה קבועות ואיזון פחמימות', NULL);


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

-- 3 rows for public.users; Roy and Eti are mock demo accounts without dog data.
INSERT INTO public.users (user_id, user_name, user_phone, user_email, user_profile, user_person, user_updatedt, user_password_hash, user_password_salt) VALUES ('1', 'שני', '0502225555', 'Shani@gmail.com', '2', '3', '2026-11-15 20:02:44.966449', 'd2eee7ee4be4344f6a3a8824b3f5a88b11cbd49ac09ad389af4ca36b08d9887fee05a4776e18c98eb99cd6be6f5c9e27e27c361832f91a413307664cc01a2be8', '9394f9b59dac16ea0600980a4bdfe9f2');
INSERT INTO public.users (user_id, user_name, user_phone, user_email, user_profile, user_person, user_password_hash, user_password_salt) VALUES ('2', 'רועי', '0500000001', 'roy@gmail.com', 2, 3, 'cd55c8eedee88f78e987687bd98413510f416a0a53352f564ef4705f3fa8df1251a164a8d2b59e3a5d1aaf043bfed25a3724288d30eaaee5c1333d7949db81de', 'e56ebaac6cecabaac4c4ca319458c3cf');
INSERT INTO public.users (user_id, user_name, user_phone, user_email, user_profile, user_person, user_password_hash, user_password_salt) VALUES ('3', 'אתי', '0500000002', 'eti@gmail.com', 2, 3, '3bc92eff8b96eb83a053508530f3479733a9c58a5c7ac927d3afe630fb72791c6dfecf7c753c007951b34d3edc68b7e567a0d734bb45b3618459f358b55564bf', 'd6d1e545af10b6786d0510cb5a1e7825');


--
-- Data for Name: activitytype; Type: TABLE DATA; Schema: public; Owner: -
--

-- 6 row(s) for public.activitytype
INSERT INTO public.activitytype (acttype_name) VALUES ('האכלה');
INSERT INTO public.activitytype (acttype_name) VALUES ('הליכה');
INSERT INTO public.activitytype (acttype_name) VALUES ('משחק');
INSERT INTO public.activitytype (acttype_name) VALUES ('אימון');
INSERT INTO public.activitytype (acttype_name) VALUES ('טיפול');
INSERT INTO public.activitytype (acttype_name) VALUES ('חיסון');

--
-- Data for Name: reminders; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.reminders (reminder_name, reminder_description) VALUES
    ('האכלה', '<שם הכלב> מחכה למנת היום'),
    ('פעילות', '<שם הכלב> רוצה לצאת טיול'),
    ('אילוף', 'הגיעה שעת הלימוד של <שם הכלב>'),
    ('תרופה', 'שעת התרופה של <שם הכלב> הגיעה'),
    ('וטרינר', 'זוהי תזכורת לתור לוטרינר של <שם הכלב>');


--
-- Data for Name: dogweightlog; Type: TABLE DATA; Schema: public; Owner: -
--

-- 11 row(s) for public.dogweightlog: demo history for Lucky (invented values), weekly weighings
-- from 2026-09-06 down to the current 35.00 kg
INSERT INTO public.dogweightlog (wl_dogid, wl_weight, wl_date) VALUES
    (1, 37.80, '2026-09-06 09:00'), (1, 37.60, '2026-09-13 09:00'), (1, 37.30, '2026-09-20 09:00'),
    (1, 37.10, '2026-09-27 09:00'), (1, 36.80, '2026-10-04 09:00'), (1, 36.50, '2026-10-11 09:00'),
    (1, 36.20, '2026-10-18 09:00'), (1, 35.80, '2026-10-25 09:00'), (1, 35.40, '2026-11-01 09:00'),
    (1, 35.20, '2026-11-08 09:00'),
    (1, 35.00, '2026-11-15 20:02:45.370755');


--
-- Data for Name: dogmedicationlog; Type: TABLE DATA; Schema: public; Owner: -
--

-- Doses given 2026-11-27 .. 2026-12-03 at 08:00, 12:00, 16:00 and 20:00 (about one in ten skipped)
INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt, medlog_notes)
SELECT 1, d + make_interval(hours => h), NULL
  FROM generate_series('2026-11-27'::timestamp, '2026-12-03'::timestamp, interval '1 day') AS d,
       unnest(ARRAY[8, 12, 16, 20]) AS h
 WHERE (extract(day FROM d)::int + h) % 10 <> 0;


--
-- Data for Name: dogactivitylog; Type: TABLE DATA; Schema: public; Owner: -
--

-- Activity journal 2026-11-20 .. 2026-12-03: two feedings and a walk a day,
-- one treatment note and one vaccination. Some walks are marked as not done.
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
SELECT 1, t.acttype_id, d + make_interval(hours => 8), NULL, 1
  FROM generate_series('2026-11-20'::timestamp, '2026-12-03'::timestamp, interval '1 day') AS d
  JOIN public.activitytype t ON t.acttype_name = 'האכלה'
UNION ALL
SELECT 1, t.acttype_id, d + make_interval(hours => 19), NULL, 1
  FROM generate_series('2026-11-20'::timestamp, '2026-12-03'::timestamp, interval '1 day') AS d
  JOIN public.activitytype t ON t.acttype_name = 'האכלה'
UNION ALL
SELECT 1, t.acttype_id, d + make_interval(hours => 17),
       CASE WHEN extract(day FROM d)::int % 5 = 0 THEN 'גשם, דילגנו על הטיול' END,
       CASE WHEN extract(day FROM d)::int % 5 = 0 THEN 0 ELSE 1 END
  FROM generate_series('2026-11-20'::timestamp, '2026-12-03'::timestamp, interval '1 day') AS d
  JOIN public.activitytype t ON t.acttype_name = 'הליכה'
UNION ALL
SELECT 1, t.acttype_id, '2026-11-25 10:30', 'בדיקה אצל הווטרינר, המפרקים במעקב', 1
  FROM public.activitytype t WHERE t.acttype_name = 'טיפול'
UNION ALL
SELECT 1, t.acttype_id, '2026-11-28 11:00', 'חיסון שנתי', 1
  FROM public.activitytype t WHERE t.acttype_name = 'חיסון';


--
-- Data for Name: consenttype; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.consenttype (ctype_code, ctype_description) VALUES ('marketing', 'Marketing messages (optional signup checkbox)');
INSERT INTO public.consenttype (ctype_code, ctype_description) VALUES ('ai_usage', 'Sending AI chat questions to the AI provider (asked at first chatbot use)');


--
-- Data for Name: userconsent; Type: TABLE DATA; Schema: public; Owner: -
--

-- 2 row(s) for public.userconsent (Shani opted in to marketing, and agreed to the AI chat before her mock conversation below)
INSERT INTO public.userconsent (cns_userid, cns_type, cns_granted, cns_version, cns_dt) VALUES ('1', 'marketing', '1', 'v1', '2026-11-15 20:02:44.966449');
INSERT INTO public.userconsent (cns_userid, cns_type, cns_granted, cns_version, cns_dt) VALUES ('1', 'ai_usage', '1', 'ai-v1', '2026-11-16 08:59:00');


--
-- Data for Name: aiconversation, aimessage; Type: TABLE DATA; Schema: public; Owner: -
--

-- Mock demo conversation for Shani (the first INSERT returns the new id, the second uses it).
WITH new_conv AS (
    INSERT INTO public.aiconversation (aic_userid, aic_title, aic_createdt, aic_updatedt)
    VALUES (1, 'כמה זמן אני צריכה ללכת עם הגור שלי?', '2026-11-16 09:00:00', '2026-11-16 09:01:00')
    RETURNING aic_id
)
INSERT INTO public.aimessage (aimsg_convid, aimsg_role, aimsg_content, aimsg_dt)
SELECT new_conv.aic_id, m.role, m.content, m.dt::timestamp
FROM new_conv, (VALUES
    ('user', 'כמה זמן אני צריכה ללכת עם הגור שלי?', '2026-11-16 09:00:00'),
    ('assistant', 'רוב הגורים נוחים עם כמה הליכות קצרות ביום. שאלי את הווטרינר עבור עצות שמותאמות לגור שלך.', '2026-11-16 09:01:00')
) AS m(role, content, dt);


--
-- Name: dogmedications_dogmed_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dogmedications_dogmed_id_seq', 1, true);


--
-- Name: dogs_dog_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dogs_dog_id_seq', 1, true);


--
-- Name: dogsparams_doprm_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dogsparams_doprm_id_seq', 22, true);


--
-- Name: dogspecialneeds_dogspneed_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- SELECT pg_catalog.setval('public.dogspecialneeds_dogspneed_id_seq', 2, true);


--
-- Name: objects_obj_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.objects_obj_id_seq', 9, true);


--
-- Name: permissions_per_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.permissions_per_id_seq', 23, true);


--
-- Name: person_prs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.person_prs_id_seq', 4, true);


--
-- Name: profile_prf_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.profile_prf_id_seq', 2, true);


--
-- Name: profilepermissions_prp_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.profilepermissions_prp_id_seq', 46, true);


--
-- Name: specialconditions_spcon_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- SELECT pg_catalog.setval('public.specialconditions_spcon_id_seq', 5, true);


--
-- Name: users_user_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_user_id_seq', 3, true);


--
-- Name: app_sessions app_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_sessions
    ADD CONSTRAINT app_sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: password_resets password_resets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_pkey PRIMARY KEY (token_hash);


--
-- Name: dogmedications dogmedications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications
    ADD CONSTRAINT dogmedications_pkey PRIMARY KEY (dogmed_id);


--
-- Name: dogs dogs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogs
    ADD CONSTRAINT dogs_pkey PRIMARY KEY (dog_id);


--
-- Name: dogsparams dogsparams_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogsparams
    ADD CONSTRAINT dogsparams_pkey PRIMARY KEY (doprm_id);


--
-- Name: dogspecialneeds dogspecialneeds_dogspneed_dogid_dogspneed_conditionid_key; Type: CONSTRAINT; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER TABLE ONLY public.dogspecialneeds
--     ADD CONSTRAINT dogspecialneeds_dogspneed_dogid_dogspneed_conditionid_key UNIQUE (dogspneed_dogid, dogspneed_conditionid);


--
-- Name: dogspecialneeds dogspecialneeds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER TABLE ONLY public.dogspecialneeds
--     ADD CONSTRAINT dogspecialneeds_pkey PRIMARY KEY (dogspneed_id);


--
-- Name: objects objects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objects
    ADD CONSTRAINT objects_pkey PRIMARY KEY (obj_id);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (per_id);


--
-- Name: person person_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.person
    ADD CONSTRAINT person_pkey PRIMARY KEY (prs_id);


--
-- Name: profile profile_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile
    ADD CONSTRAINT profile_pkey PRIMARY KEY (prf_id);


--
-- Name: profilepermissions profilepermissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profilepermissions
    ADD CONSTRAINT profilepermissions_pkey PRIMARY KEY (prp_id);


--
-- Name: profilepermissions profilepermissions_prp_profile_prp_permission_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profilepermissions
    ADD CONSTRAINT profilepermissions_prp_profile_prp_permission_key UNIQUE (prp_profile, prp_permission);


--
-- Name: specialconditions specialconditions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER TABLE ONLY public.specialconditions
--     ADD CONSTRAINT specialconditions_pkey PRIMARY KEY (spcon_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: users users_user_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_user_email_key UNIQUE (user_email);


--
-- Name: users users_user_phone_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_user_phone_key UNIQUE (user_phone);


--
-- Name: app_sessions app_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_sessions
    ADD CONSTRAINT app_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: password_resets password_resets_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: dogmedications dogmedications_dogmed_dogid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications
    ADD CONSTRAINT dogmedications_dogmed_dogid_fkey FOREIGN KEY (dogmed_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: dogs dogs_dog_owner_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogs
    ADD CONSTRAINT dogs_dog_owner_fkey FOREIGN KEY (dog_owner) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogs
    ADD CONSTRAINT dogs_dog_updatedby_fkey FOREIGN KEY (dog_updatedby) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: dogs dogs_dog_type_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogs
    ADD CONSTRAINT dogs_dog_type_fkey FOREIGN KEY (dog_type) REFERENCES public.dogsparams(doprm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogspecialneeds dogspecialneeds_dogspneed_conditionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER TABLE ONLY public.dogspecialneeds
--     ADD CONSTRAINT dogspecialneeds_dogspneed_conditionid_fkey FOREIGN KEY (dogspneed_conditionid) REFERENCES public.specialconditions(spcon_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogspecialneeds dogspecialneeds_dogspneed_dogid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
-- NOT IMPLEMENTED: special conditions are future work (not part of the class presentation).
-- Remove the leading '-- ' from the lines below (and from the matching lines of this table
-- in the other sections) to create it.

-- ALTER TABLE ONLY public.dogspecialneeds
--     ADD CONSTRAINT dogspecialneeds_dogspneed_dogid_fkey FOREIGN KEY (dogspneed_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: permissions permissions_per_objtype_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_per_objtype_fkey FOREIGN KEY (per_objtype) REFERENCES public.objects(obj_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: profilepermissions profilepermissions_prp_permission_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profilepermissions
    ADD CONSTRAINT profilepermissions_prp_permission_fkey FOREIGN KEY (prp_permission) REFERENCES public.permissions(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: profilepermissions profilepermissions_prp_profile_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profilepermissions
    ADD CONSTRAINT profilepermissions_prp_profile_fkey FOREIGN KEY (prp_profile) REFERENCES public.profile(prf_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: users users_user_person_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_user_person_fkey FOREIGN KEY (user_person) REFERENCES public.person(prs_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: users users_user_profile_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_user_profile_fkey FOREIGN KEY (user_profile) REFERENCES public.profile(prf_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: foreign keys for the history tables; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogactivitylog
    ADD CONSTRAINT dogactivitylog_actlog_dogid_fkey FOREIGN KEY (actlog_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogactivitylog
    ADD CONSTRAINT dogactivitylog_actlog_type_fkey FOREIGN KEY (actlog_type) REFERENCES public.activitytype(acttype_id) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE ONLY public.dogmedicationlog
    ADD CONSTRAINT dogmedicationlog_medlog_medid_fkey FOREIGN KEY (medlog_medid) REFERENCES public.dogmedications(dogmed_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogweightlog
    ADD CONSTRAINT dogweightlog_wl_dogid_fkey FOREIGN KEY (wl_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: dogaccess foreign keys; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogaccess
    ADD CONSTRAINT dogaccess_dogacc_dogid_fkey FOREIGN KEY (dogacc_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogaccess
    ADD CONSTRAINT dogaccess_dogacc_userid_fkey FOREIGN KEY (dogacc_userid) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: userconsent userconsent_cns_userid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.userconsent
    ADD CONSTRAINT userconsent_cns_userid_fkey FOREIGN KEY (cns_userid) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.userconsent
    ADD CONSTRAINT userconsent_cns_type_fkey FOREIGN KEY (cns_type) REFERENCES public.consenttype(ctype_code) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: aiconversation / aimessage foreign keys; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.aiconversation
    ADD CONSTRAINT aiconversation_aic_userid_fkey FOREIGN KEY (aic_userid) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.aimessage
    ADD CONSTRAINT aimessage_aimsg_convid_fkey FOREIGN KEY (aimsg_convid) REFERENCES public.aiconversation(aic_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Right to be forgotten (spec 7.3): the account and all of its data are deleted immediately
--

-- Log of deleted users. It holds only the numeric user id and the deletion time: no name, email,
-- phone or dog data. There is deliberately NO foreign key to users, so the row survives the
-- deletion. user_id values come from a sequence and are never reused, so a logged id can't hit
-- a new user.
CREATE TABLE public.erasurerequest (
    ers_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    ers_userid integer NOT NULL,
    ers_erasedt timestamp without time zone DEFAULT now() NOT NULL
);

-- A dog must never be left without an owner. Before a user is deleted, each dog they own that has
-- a co-owner is handed to its oldest co-owner (dogs.dog_owner), who no longer needs a dogaccess row.
-- Dogs without a co-owner are not touched: they are deleted with the user, as before.
CREATE FUNCTION public.hand_over_dogs(p_user_id integer)
RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.dogs AS d
       SET dog_owner = c.dogacc_userid
      FROM (SELECT DISTINCT ON (dogacc_dogid) dogacc_dogid, dogacc_userid
              FROM public.dogaccess
             WHERE dogacc_role = 'coowner'
             ORDER BY dogacc_dogid, dogacc_id) AS c
     WHERE d.dog_owner = p_user_id AND d.dog_id = c.dogacc_dogid;

    DELETE FROM public.dogaccess AS a
     USING public.dogs AS d
     WHERE a.dogacc_dogid = d.dog_id AND a.dogacc_userid = d.dog_owner;
END;
$$;

-- Deletes one user and all of their data (dogs, medications, logs, consents and so on cascade),
-- and logs the id. Dogs that have a co-owner are kept and handed over (see hand_over_dogs).
-- Returns false if the user was already gone.
CREATE FUNCTION public.erase_user(p_user_id integer)
RETURNS boolean
LANGUAGE plpgsql AS $$
DECLARE
    v_deleted integer;
BEGIN
    PERFORM public.hand_over_dogs(p_user_id);
    DELETE FROM public.users WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

    IF v_deleted > 0 THEN
        INSERT INTO public.erasurerequest (ers_userid) VALUES (p_user_id);
    END IF;
    RETURN v_deleted > 0;
END;
$$;

-- Run this after restoring a backup: it deletes again anyone erased since the backup was taken.
-- Returns the number of users deleted.
CREATE FUNCTION public.reapply_erasures()
RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
    v_count integer;
BEGIN
    PERFORM public.hand_over_dogs(ers_userid) FROM public.erasurerequest;
    DELETE FROM public.users
     WHERE user_id IN (SELECT ers_userid FROM public.erasurerequest);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

<<<<<<< HEAD
-- Replaces today's checklist snapshot for one dog. It validates access and the current
-- activity/training/medication lists, preserving unrelated journal entries.
CREATE PROCEDURE public.save_dog_checklist(
    IN p_dog_id integer,
    IN p_user_id integer,
    IN p_activity_ids integer[],
    IN p_activity_completed smallint[],
    IN p_feedings boolean[],
    IN p_training_ids integer[],
    IN p_training_completed smallint[],
    IN p_medication_ids integer[],
    IN p_medication_doses integer[],
    OUT p_saved_at timestamp without time zone,
    OUT p_warnings text[]
)
LANGUAGE plpgsql AS $$
DECLARE
    v_activity_level smallint;
    v_feeding_type_id integer;
    v_index integer;
    v_activity_id integer;
    v_training_id integer;
    v_medication_id integer;
    v_medication_doses integer;
    v_dose_index integer;
BEGIN
    SELECT d.dog_activitylevel INTO v_activity_level
      FROM public.dogs AS d
     WHERE d.dog_id = p_dog_id
       AND (
            d.dog_owner = p_user_id
            OR EXISTS (
                SELECT 1 FROM public.dogaccess AS a
                 WHERE a.dogacc_dogid = d.dog_id
                   AND a.dogacc_userid = p_user_id
            )
       )
     FOR UPDATE OF d;

    IF v_activity_level IS NULL THEN
        RAISE EXCEPTION 'לא נמצא כלב בחשבון הזה.'
            USING ERRCODE = 'P0404';
    END IF;

    SELECT acttype_id INTO v_feeding_type_id
      FROM public.activitytype
     WHERE acttype_name = 'האכלה';
    IF v_feeding_type_id IS NULL THEN
        RAISE EXCEPTION 'The feeding activity type is missing from the database';
    END IF;

    IF cardinality(p_activity_ids) <> cardinality(p_activity_completed)
       OR cardinality(p_training_ids) <> cardinality(p_training_completed)
       OR cardinality(p_feedings) <> 5
       OR cardinality(p_medication_ids) <> cardinality(p_medication_doses)
       OR EXISTS (
            SELECT 1 FROM unnest(p_activity_completed) AS completed
             WHERE completed NOT IN (0, 1)
       )
       OR EXISTS (
            SELECT 1 FROM unnest(p_training_completed) AS completed
             WHERE completed NOT IN (0, 1)
       )
       OR EXISTS (
            SELECT 1 FROM unnest(p_medication_doses) AS doses
             WHERE doses IS NULL OR doses < 0
       ) THEN
        RAISE EXCEPTION 'רשימת הפעילויות השתנתה. רעננו את הדף ונסו שוב.'
            USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM unnest(p_activity_ids) AS id
         WHERE id IS NULL
            OR NOT EXISTS (
                SELECT 1 FROM public.dailyactivity
                 WHERE dact_id = id AND dact_activitylevel = v_activity_level
            )
    ) OR (
        SELECT count(DISTINCT id) FROM unnest(p_activity_ids) AS id
    ) <> cardinality(p_activity_ids)
       OR cardinality(p_activity_ids) <> (
            SELECT count(*) FROM public.dailyactivity
             WHERE dact_activitylevel = v_activity_level
       ) THEN
        RAISE EXCEPTION 'רשימת הפעילויות השתנתה. רעננו את הדף ונסו שוב.'
            USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM unnest(p_training_ids) AS id
         WHERE id IS NULL
            OR NOT EXISTS (
                SELECT 1 FROM public.training
                 WHERE trn_id = id
                   AND (
                        NOT EXISTS (
                            SELECT 1 FROM public.dogtraining AS dt
                             WHERE dt.dtrn_trainingid = trn_id
                               AND dt.dtrn_dogid = p_dog_id
                        )
                        OR EXISTS (
                            SELECT 1 FROM public.dogtraininglog AS tl
                             WHERE tl.dtrnlog_trainingid = trn_id
                               AND tl.dtrnlog_dogid = p_dog_id
                               AND tl.dtrnlog_completed = 1
                               AND tl.dtrnlog_date = current_date
                        )
                   )
            )
    ) OR (
        SELECT count(DISTINCT id) FROM unnest(p_training_ids) AS id
    ) <> cardinality(p_training_ids)
       OR cardinality(p_training_ids) <> (
            SELECT count(*)
              FROM public.training AS t
             WHERE NOT EXISTS (
                    SELECT 1 FROM public.dogtraining AS dt
                     WHERE dt.dtrn_trainingid = t.trn_id
                       AND dt.dtrn_dogid = p_dog_id
                   )
                OR EXISTS (
                    SELECT 1 FROM public.dogtraininglog AS tl
                     WHERE tl.dtrnlog_trainingid = t.trn_id
                       AND tl.dtrnlog_dogid = p_dog_id
                       AND tl.dtrnlog_completed = 1
                       AND tl.dtrnlog_date = current_date
                )
       ) THEN
        RAISE EXCEPTION 'רשימת הפעילויות השתנתה. רעננו את הדף ונסו שוב.'
            USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM unnest(p_medication_ids) WITH ORDINALITY AS m(id, ord)
          JOIN unnest(p_medication_doses) WITH ORDINALITY AS d(dose, ord)
            USING (ord)
         WHERE id IS NULL
            OR NOT EXISTS (
                SELECT 1 FROM public.dogmedications AS dm
                 WHERE dm.dogmed_id = id
                   AND dm.dogmed_dogid = p_dog_id
                   AND (dm.dogmed_startdt IS NULL OR dm.dogmed_startdt <= current_date)
                   AND (dm.dogmed_enddt IS NULL OR dm.dogmed_enddt >= current_date)
                   AND dm.dogmed_frequency > 0
                   AND dose <= dm.dogmed_frequency
            )
    ) OR (
        SELECT count(DISTINCT id) FROM unnest(p_medication_ids) AS id
    ) <> cardinality(p_medication_ids)
       OR cardinality(p_medication_ids) <> (
            SELECT count(*)
              FROM public.dogmedications AS dm
             WHERE dm.dogmed_dogid = p_dog_id
               AND (dm.dogmed_startdt IS NULL OR dm.dogmed_startdt <= current_date)
               AND (dm.dogmed_enddt IS NULL OR dm.dogmed_enddt >= current_date)
               AND dm.dogmed_frequency > 0
       ) THEN
        RAISE EXCEPTION 'רשימת הפעילויות השתנתה. רעננו את הדף ונסו שוב.'
            USING ERRCODE = 'P0001';
    END IF;

    p_saved_at := CURRENT_TIMESTAMP::timestamp;
    p_warnings := ARRAY(
        SELECT format(
            'לא ניתן לפענח את תדירות התרופה %s; היא לא נכללה בשמירה.',
            COALESCE(dm.dogmed_medication, dm.dogmed_id::text)
        )
          FROM public.dogmedications AS dm
         WHERE dm.dogmed_dogid = p_dog_id
           AND (dm.dogmed_startdt IS NULL OR dm.dogmed_startdt <= current_date)
           AND (dm.dogmed_enddt IS NULL OR dm.dogmed_enddt >= current_date)
           AND (dm.dogmed_frequency IS NULL OR dm.dogmed_frequency <= 0)
    );

    DELETE FROM public.dogactivitylog
     WHERE actlog_dogid = p_dog_id
       AND (actlog_dailyid IS NOT NULL OR
            (actlog_type = v_feeding_type_id AND actlog_notes ~ '^האכלה [1-5]$'));
    DELETE FROM public.dogmedicationlog
     WHERE medlog_medid IN (
        SELECT dogmed_id FROM public.dogmedications WHERE dogmed_dogid = p_dog_id
     );
    DELETE FROM public.dogtraininglog WHERE dtrnlog_dogid = p_dog_id;

    FOR v_index IN 1..cardinality(p_activity_ids) LOOP
        v_activity_id := p_activity_ids[v_index];
        INSERT INTO public.dogactivitylog
            (actlog_dogid, actlog_type, actlog_date, actlog_notes,
             actlog_completed, actlog_dailyid)
        SELECT p_dog_id, dact_type, p_saved_at, dact_name,
               p_activity_completed[v_index], dact_id
          FROM public.dailyactivity
         WHERE dact_id = v_activity_id;
    END LOOP;

    FOR v_index IN 1..cardinality(p_feedings) LOOP
        IF p_feedings[v_index] THEN
            INSERT INTO public.dogactivitylog
                (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
            VALUES
                (p_dog_id, v_feeding_type_id, p_saved_at,
                 'האכלה ' || v_index::text, 1);
        END IF;
    END LOOP;

    FOR v_index IN 1..cardinality(p_training_ids) LOOP
        v_training_id := p_training_ids[v_index];
        INSERT INTO public.dogtraininglog
            (dtrnlog_dogid, dtrnlog_trainingid, dtrnlog_date,
             dtrnlog_savedt, dtrnlog_completed)
        VALUES
            (p_dog_id, v_training_id, current_date,
             p_saved_at, p_training_completed[v_index]);

        IF p_training_completed[v_index] = 1 THEN
            INSERT INTO public.dogtraining (dtrn_dogid, dtrn_trainingid)
            VALUES (p_dog_id, v_training_id)
            ON CONFLICT (dtrn_dogid, dtrn_trainingid) DO NOTHING;
        END IF;
    END LOOP;

    FOR v_index IN 1..cardinality(p_medication_ids) LOOP
        v_medication_id := p_medication_ids[v_index];
        v_medication_doses := p_medication_doses[v_index];
        FOR v_dose_index IN 1..v_medication_doses LOOP
            INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt)
            VALUES (v_medication_id, p_saved_at);
        END LOOP;
    END LOOP;
END;
$$;
=======
-- Creates a new dog or updates an existing dog and replaces the related plan state.
-- p_dog_id is NULL for creation and contains the resulting dog id after CALL.
CREATE PROCEDURE public.upsert_dog(
    INOUT p_dog_id integer,
    IN p_user_id integer,
    IN p_name character varying,
    IN p_type_id integer,
    IN p_weight numeric,
    IN p_birthdate date,
    IN p_isfirst smallint,
    IN p_isspecialneeds smallint,
    IN p_activitylevel smallint,
    IN p_ismale smallint,
    IN p_isspayed smallint,
    IN p_medication_supplied boolean,
    IN p_has_medication boolean,
    IN p_medication_name character varying,
    IN p_medication_frequency integer,
    IN p_medication_dosage integer,
    IN p_medication_unit character varying,
    IN p_medication_notes text
)
LANGUAGE plpgsql AS $$
DECLARE
    v_medication_id integer;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.dogsparams WHERE doprm_id = p_type_id) THEN
        RAISE EXCEPTION 'סוג או תת-סוג הכלב שנבחרו אינם קיימים.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_dog_id IS NULL THEN
        INSERT INTO public.dogs
            (dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst,
             dog_isspecialneeds, dog_isactive, dog_updatedby,
             dog_activitylevel, dog_ismale, dog_isspayed)
        VALUES
            (p_user_id, p_name, p_type_id, p_weight, p_birthdate, p_isfirst,
             p_isspecialneeds, 1, p_user_id,
             p_activitylevel, p_ismale, p_isspayed)
        RETURNING dog_id INTO p_dog_id;
    ELSE
        UPDATE public.dogs
           SET dog_name = p_name, dog_type = p_type_id, dog_weight = p_weight,
               dog_birthdate = p_birthdate, dog_isfirst = p_isfirst,
               dog_isspecialneeds = p_isspecialneeds, dog_activitylevel = p_activitylevel,
               dog_ismale = p_ismale, dog_isspayed = p_isspayed,
               dog_updatedt = CURRENT_TIMESTAMP, dog_updatedby = p_user_id
         WHERE dog_id = p_dog_id;

        DELETE FROM public.dogactivitylog
         WHERE actlog_dogid = p_dog_id
           AND (actlog_dailyid IS NOT NULL OR actlog_notes ~ '^האכלה [1-5]$');
        DELETE FROM public.dogtraininglog WHERE dtrnlog_dogid = p_dog_id;
        DELETE FROM public.dogtraining WHERE dtrn_dogid = p_dog_id;
        DELETE FROM public.dogmedicationlog
         WHERE medlog_medid IN (
             SELECT dogmed_id FROM public.dogmedications WHERE dogmed_dogid = p_dog_id
         );
    END IF;

    IF p_medication_supplied THEN
        SELECT dogmed_id INTO v_medication_id
          FROM public.dogmedications
         WHERE dogmed_dogid = p_dog_id
           AND (dogmed_enddt IS NULL OR dogmed_enddt >= current_date)
           AND (dogmed_startdt IS NULL OR dogmed_startdt <= current_date)
         ORDER BY dogmed_id
         LIMIT 1
         FOR UPDATE;

        IF p_has_medication THEN
            IF v_medication_id IS NOT NULL THEN
                UPDATE public.dogmedications
                   SET dogmed_medication = p_medication_name,
                       dogmed_frequency = p_medication_frequency,
                       dogmed_dosage = p_medication_dosage,
                       dogmed_unit = p_medication_unit,
                       dogmed_notes = p_medication_notes,
                       dogmed_updatedt = CURRENT_TIMESTAMP
                 WHERE dogmed_id = v_medication_id;
            ELSE
                INSERT INTO public.dogmedications
                    (dogmed_dogid, dogmed_medication, dogmed_frequency, dogmed_dosage,
                     dogmed_unit, dogmed_notes, dogmed_startdt)
                VALUES
                    (p_dog_id, p_medication_name, p_medication_frequency, p_medication_dosage,
                     p_medication_unit, p_medication_notes, current_date);
            END IF;
        ELSE
            IF v_medication_id IS NOT NULL THEN
                DELETE FROM public.dogmedications WHERE dogmed_id = v_medication_id;
            END IF;
        END IF;
    END IF;
END;
$$;

>>>>>>> main

--
-- Daily activity checklist (spec 5.1.2, 5.2.6)
-- dogs.dog_activitylevel: 1 = low, 2 = medium, 3 = high.
-- dailyactivity: the recommended daily activities for each activity level. dact_type is the
-- kind of activity (see activitytype).
-- The done marks are kept in dogactivitylog: a row with actlog_dailyid = the checklist item
-- means "this dog did this item" at actlog_date (so it also shows in the activity journal).
-- The list is clean every new day without any job: an item counts as done only if it has a
-- completed log row dated today. All texts and demo rows are mock data.
--

CREATE TABLE public.dailyactivity (
    dact_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    dact_activitylevel smallint NOT NULL,
    dact_name text NOT NULL,
    dact_type integer NOT NULL REFERENCES public.activitytype(acttype_id) ON UPDATE CASCADE ON DELETE RESTRICT,
    dact_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT dailyactivity_dact_activitylevel_check CHECK (dact_activitylevel BETWEEN 1 AND 3)
);

CREATE INDEX dailyactivity_level_idx ON public.dailyactivity (dact_activitylevel);
CREATE INDEX dailyactivity_type_idx ON public.dailyactivity (dact_type);

INSERT INTO public.dailyactivity (dact_activitylevel, dact_name, dact_type)
SELECT v.lvl, v.name, t.acttype_id
  FROM (VALUES
    (1, 'טיול קצר של 15 דקות בבוקר', 'הליכה'),
    (1, 'טיול קצר של 15 דקות בערב', 'הליכה'),
    (1, 'משחק עדין בבית, 10 דקות', 'משחק'),
    (1, 'ליטוף והברשה, 5 דקות', 'טיפול'),
    (2, 'טיול של 30 דקות בבוקר', 'הליכה'),
    (2, 'טיול של 30 דקות בערב', 'הליכה'),
    (2, 'משחק הבאת כדור, 15 דקות', 'משחק'),
    (2, 'אימון קצר, 5 דקות', 'אימון'),
    (3, 'ריצה או טיול ארוך של 45 דקות בבוקר', 'הליכה'),
    (3, 'טיול של 30 דקות בערב', 'הליכה'),
    (3, 'משחק הבאת כדור או פריסבי, 20 דקות', 'משחק'),
    (3, 'משחק חיפוש או אתגר חשיבה, 10 דקות', 'משחק')
  ) AS v(lvl, name, type)
  JOIN public.activitytype t ON t.acttype_name = v.type;

-- dogactivitylog is created earlier, so its link to dailyactivity is added here.
ALTER TABLE public.dogactivitylog
    ADD CONSTRAINT dogactivitylog_actlog_dailyid_fkey FOREIGN KEY (actlog_dailyid)
    REFERENCES public.dailyactivity(dact_id) ON UPDATE CASCADE ON DELETE SET NULL;
CREATE INDEX dogactivitylog_daily_idx ON public.dogactivitylog (actlog_dailyid);

-- Demo: Lucky (activity level 2) did two items today and three yesterday.
INSERT INTO public.dogactivitylog (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed, actlog_dailyid)
SELECT 1, dact_type, current_date + time '07:30', dact_name, 1, dact_id FROM public.dailyactivity
 WHERE dact_activitylevel = 2 AND dact_name IN ('טיול של 30 דקות בבוקר', 'אימון קצר, 5 דקות')
UNION ALL
SELECT 1, dact_type, (current_date - 1) + time '07:30', dact_name, 1, dact_id FROM public.dailyactivity
 WHERE dact_activitylevel = 2 AND dact_name <> 'אימון קצר, 5 דקות';


--
-- Alerts (daily reminders)
-- The user sets a time of day and the app notifies him every day at that time.
-- An alert is for ONE of two things: a medication (alert_medid -> dogmedications) or a kind of
-- activity (alert_type -> activitytype). The CHECK keeps exactly one of them filled.
-- alert_time is the hour of the day. alert_active = 0 pauses the alert without deleting it.
-- alert_lastsentdt is when the app last notified, so it does not notify twice on the same day.
-- All rows below are mock data.
--

CREATE TABLE public.alerts (
    alert_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    alert_dogid integer NOT NULL REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE,
    alert_medid integer REFERENCES public.dogmedications(dogmed_id) ON UPDATE CASCADE ON DELETE CASCADE,
    alert_type integer REFERENCES public.activitytype(acttype_id) ON UPDATE CASCADE ON DELETE RESTRICT,
    alert_title character varying(100) NOT NULL,
    alert_time time without time zone NOT NULL,
    alert_active smallint DEFAULT 1 NOT NULL,
    alert_lastsentdt timestamp without time zone,
    alert_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT alerts_alert_active_check CHECK (alert_active IN (0, 1)),
    CONSTRAINT alerts_one_target_check CHECK ((alert_medid IS NOT NULL) <> (alert_type IS NOT NULL))
);

CREATE INDEX alerts_dog_idx ON public.alerts (alert_dogid);
CREATE INDEX alerts_time_idx ON public.alerts (alert_time);

-- Demo: Lucky has two medication alerts and one walk alert.
INSERT INTO public.alerts (alert_dogid, alert_medid, alert_title, alert_time)
SELECT dogmed_dogid, dogmed_id, 'תזכורת: ' || dogmed_medication, time '08:00'
  FROM public.dogmedications WHERE dogmed_id = 1
UNION ALL
SELECT dogmed_dogid, dogmed_id, 'תזכורת: ' || dogmed_medication, time '20:00'
  FROM public.dogmedications WHERE dogmed_id = 1;

INSERT INTO public.alerts (alert_dogid, alert_type, alert_title, alert_time)
SELECT 1, acttype_id, 'זמן לטיול הערב', time '18:00'
  FROM public.activitytype WHERE acttype_name = 'הליכה';


--
-- Training exercises (one time, the same for every dog)
-- training: the exercises. trn_level: 1 = must know, 2 = good to know, 3 = bonus tricks.
-- dogtraining: a row means "this dog already completed this exercise". Exercises with no row
-- for the dog are the ones still to recommend (lowest level first).
-- The texts and demo rows are mock data.
--

CREATE TABLE public.training (
    trn_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    trn_level smallint NOT NULL,
    trn_name character varying(60) NOT NULL UNIQUE,
    trn_description text,
    trn_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_trn_level_check CHECK (trn_level BETWEEN 1 AND 3)
);

INSERT INTO public.training (trn_level, trn_name, trn_description) VALUES
    (1, 'צרכים בחוץ', 'לא עושים צרכים בבית. הכלב מחכה לטיול או לגינה.'),
    (1, 'ישיבה', 'הכלב יושב בפקודה "שב".'),
    (1, 'הגעה לקריאה', 'הכלב מגיע אליכם כשקוראים לו.'),
    (1, 'הליכה ברצועה', 'הכלב הולך לצידכם ולא מושך ברצועה.'),
    (2, 'שכיבה', 'הכלב שוכב בפקודה "שכב".'),
    (2, 'להישאר במקום', 'הכלב נשאר במקומו עד שמרשים לו לזוז.'),
    (2, 'להשאיר', 'הכלב לא נוגע באוכל או בחפץ כשאומרים "עזוב".'),
    (2, 'לשחרר חפץ', 'הכלב משחרר חפץ מהפה בפקודה "תן".'),
    (3, 'לתת כפה', 'הכלב נותן כפה בפקודה.'),
    (3, 'להסתובב', 'הכלב מסתובב סביב עצמו בפקודה.'),
    (3, 'להתגלגל', 'הכלב מתגלגל על הגב בפקודה.'),
    (3, 'לשחק מת', 'הכלב שוכב על הצד ולא זז בפקודה.');

CREATE TABLE public.dogtraining (
    dtrn_dogid integer NOT NULL REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE,
    dtrn_trainingid integer NOT NULL REFERENCES public.training(trn_id) ON UPDATE CASCADE ON DELETE CASCADE,
    dtrn_completedt date DEFAULT current_date NOT NULL,
    PRIMARY KEY (dtrn_dogid, dtrn_trainingid)
);

CREATE INDEX dogtraining_training_idx ON public.dogtraining (dtrn_trainingid);

-- Demo: Lucky already knows four exercises.
INSERT INTO public.dogtraining (dtrn_dogid, dtrn_trainingid, dtrn_completedt)
SELECT 1, trn_id, date '2026-11-10' FROM public.training
 WHERE trn_name IN ('צרכים בחוץ', 'ישיבה', 'הגעה לקריאה', 'שכיבה');

-- Latest daily checklist state for training exercises (mock training definitions are above).
CREATE TABLE public.dogtraininglog (
    dtrnlog_id integer GENERATED BY DEFAULT AS IDENTITY NOT NULL,
    dtrnlog_dogid integer NOT NULL,
    dtrnlog_trainingid integer NOT NULL,
    dtrnlog_date date NOT NULL DEFAULT current_date,
    dtrnlog_savedt timestamp with time zone NOT NULL DEFAULT now(),
    dtrnlog_completed smallint NOT NULL
);

-- A reminder belongs to a dog, never to an individual account. The selected target columns point
-- to the existing checklist item where applicable; feeding stores one of the five daily slots.
CREATE TABLE public.dogreminder (
    dogreminder_id integer GENERATED BY DEFAULT AS IDENTITY NOT NULL,
    dogreminder_dogid integer NOT NULL,
    dogreminder_reminderid integer NOT NULL,
    dogreminder_isrecurring boolean NOT NULL,
    dogreminder_days smallint[] DEFAULT '{}'::smallint[] NOT NULL,
    dogreminder_times time without time zone[] DEFAULT '{}'::time without time zone[] NOT NULL,
    dogreminder_onceat timestamp without time zone,
    dogreminder_feedingslot smallint,
    dogreminder_dailyactivityid integer,
    dogreminder_trainingid integer,
    dogreminder_medicationid integer,
    dogreminder_last_completed_at timestamp without time zone,
    CONSTRAINT dogreminder_schedule_check CHECK (
        (dogreminder_isrecurring
            AND dogreminder_onceat IS NULL
            AND cardinality(dogreminder_days) > 0
            AND cardinality(dogreminder_times) > 0)
        OR
        (NOT dogreminder_isrecurring
            AND dogreminder_onceat IS NOT NULL
            AND cardinality(dogreminder_days) = 0
            AND cardinality(dogreminder_times) = 0)
    ),
    CONSTRAINT dogreminder_target_check CHECK (
        num_nonnulls(dogreminder_feedingslot, dogreminder_dailyactivityid,
                     dogreminder_trainingid, dogreminder_medicationid) <= 1
    ),
    CONSTRAINT dogreminder_feedingslot_check CHECK (
        dogreminder_feedingslot IS NULL OR dogreminder_feedingslot BETWEEN 1 AND 5
    ),
    CONSTRAINT dogreminder_days_check CHECK (
        dogreminder_days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]
    )
);

CREATE INDEX dogreminder_dog_idx ON public.dogreminder (dogreminder_dogid);
CREATE INDEX dogreminder_schedule_idx ON public.dogreminder (dogreminder_onceat);

CREATE TABLE public.dogreminderresponse (
    drr_dogreminderid integer NOT NULL,
    drr_userid integer NOT NULL,
    drr_occurrence timestamp without time zone NOT NULL,
    drr_response character varying(10) NOT NULL
);

-- Placeholder row for the class demo; real users can add any number of reminders in the app.
INSERT INTO public.dogreminder
    (dogreminder_dogid, dogreminder_reminderid, dogreminder_isrecurring, dogreminder_onceat)
SELECT 1, reminder_id, false, (current_date + 1) + time '09:00'
  FROM public.reminders
 WHERE reminder_name = 'וטרינר';

-- Food recommendation (spec 5.3.4): one text for each combination of age level and weight level.
-- Age level: 1 puppy, 2 adult, 3 senior. Weight level: 1 underweight, 2 normal, 3 overweight.
-- The texts are general placeholders and may be replaced later.
CREATE TABLE public.foodrecommendation (
    forec_agelevel smallint NOT NULL,
    forec_weightlevel smallint NOT NULL,
    forec_recommend text NOT NULL,
    forec_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    PRIMARY KEY (forec_agelevel, forec_weightlevel),
    CONSTRAINT foodrecommendation_forec_agelevel_check CHECK (forec_agelevel BETWEEN 1 AND 3),
    CONSTRAINT foodrecommendation_forec_weightlevel_check CHECK (forec_weightlevel BETWEEN 1 AND 3)
);

INSERT INTO public.foodrecommendation (forec_agelevel, forec_weightlevel, forec_recommend) VALUES
    (1, 1, 'גור במשקל נמוך: מזון גורים עתיר אנרגיה וחלבון, 3-4 ארוחות ביום. אם המשקל לא עולה, התייעצו עם וטרינר.'),
    (1, 2, 'גור במשקל תקין: המשיכו בהאכלה כפי שעשיתם עד היום, במזון גורים ובמנות מדודות.'),
    (1, 3, 'גור במשקל עודף: מזון גורים במנות מדודות, בלי נשנושים ותוספות, ופעילות מתונה. התייעצו עם וטרינר.'),
    (2, 1, 'בוגר במשקל נמוך: יש להתחיל האכלה במזון עתיר שומן וקלוריות, ולהגדיל מעט את המנות.'),
    (2, 2, 'בוגר במשקל תקין: המשיכו בהאכלה כפי שעשיתם עד היום.'),
    (2, 3, 'בוגר במשקל עודף: יש להתחיל האכלה במזון מופחת שומן, להקטין מנות ולהוסיף פעילות.'),
    (3, 1, 'מבוגר במשקל נמוך: מזון עשיר בקלוריות וקל לעיכול, ומומלצת בדיקה אצל וטרינר.'),
    (3, 2, 'מבוגר במשקל תקין: המשיכו בהאכלה כפי שעשיתם עד היום, במזון למבוגרים.'),
    (3, 3, 'מבוגר במשקל עודף: יש להתחיל האכלה במזון מופחת שומן ובקלוריות מופחתות, עם תמיכה במפרקים. מומלץ להתייעץ עם וטרינר.');

-- One row per dog: its age in months, age level and weight level.
-- The levels come from the dog's breed row in dogsparams (dog_type).
-- age_level is NULL if the dog is under 1 month old. weight_level is NULL if age_level is.
CREATE VIEW public.dogstatus AS
SELECT d.dog_id,
       m.age_months,
       l.age_level,
       CASE l.age_level WHEN 1 THEN 'גור' WHEN 2 THEN 'בוגר' WHEN 3 THEN 'מבוגר' END AS age_name,
       CASE
           WHEN l.age_level IS NULL THEN NULL
           WHEN d.dog_weight < CASE l.age_level WHEN 1 THEN p.doprm_puppy_weightfrom
                                                WHEN 2 THEN p.doprm_adult_weightfrom
                                                ELSE p.doprm_senior_weightfrom END THEN 1
           WHEN d.dog_weight > CASE l.age_level WHEN 1 THEN p.doprm_puppy_weightto
                                                WHEN 2 THEN p.doprm_adult_weightto
                                                ELSE p.doprm_senior_weightto END THEN 3
           ELSE 2
       END AS weight_level
  FROM public.dogs d
  JOIN public.dogsparams p ON p.doprm_id = d.dog_type
 CROSS JOIN LATERAL (
       SELECT (date_part('year', age(current_date, d.dog_birthdate)) * 12
             + date_part('month', age(current_date, d.dog_birthdate)))::integer AS age_months
 ) m
 CROSS JOIN LATERAL (
       SELECT CASE WHEN m.age_months < 1 THEN NULL
                   WHEN m.age_months <= p.doprm_puppytomonths THEN 1
                   WHEN m.age_months <= p.doprm_adulttomonths THEN 2
                   ELSE 3 END AS age_level
 ) l;


--
-- Period filter and export source (spec 5.3.2, 5.3.5, 5.3.6)
--

-- One journal of everything that happened to a dog: activity entries, weighings and medication doses.
-- dj_source says where the row came from. dj_detail is a short free text for display and export.
CREATE VIEW public.dogjournal AS
SELECT a.actlog_dogid AS dj_dogid,
       a.actlog_date AS dj_date,
       'activity'::text AS dj_source,
       t.acttype_name AS dj_event,
       concat_ws(' | ', a.actlog_notes,
                 CASE WHEN a.actlog_completed = 0 THEN 'לא בוצע' END) AS dj_detail
  FROM public.dogactivitylog a
  JOIN public.activitytype t ON t.acttype_id = a.actlog_type
UNION ALL
SELECT w.wl_dogid, w.wl_date, 'weight', 'משקל', w.wl_weight::text || ' ק"ג'
  FROM public.dogweightlog w
UNION ALL
SELECT m.dogmed_dogid, l.medlog_givendt, 'medication', m.dogmed_medication,
       concat_ws(' ', m.dogmed_dosage::text, m.dogmed_unit)
  FROM public.dogmedicationlog l
  JOIN public.dogmedications m ON m.dogmed_id = l.medlog_medid;

-- The journal of one dog for the last 'week' (7 days), 'month' (1 month) or 'year' (1 year),
-- newest first. Any other period name is an error. The backend can turn the result into a
-- CSV or PDF file for export.
CREATE FUNCTION public.dogjournal_period(p_dogid integer, p_period text)
RETURNS SETOF public.dogjournal
LANGUAGE plpgsql STABLE AS $$
DECLARE
    v_since timestamp;
BEGIN
    v_since := CASE p_period
                   WHEN 'week'  THEN now() - interval '7 days'
                   WHEN 'month' THEN now() - interval '1 month'
                   WHEN 'year'  THEN now() - interval '1 year'
               END;
    IF v_since IS NULL THEN
        RAISE EXCEPTION 'Unknown period %, use week, month or year', p_period;
    END IF;
    RETURN QUERY
        SELECT * FROM public.dogjournal
         WHERE dj_dogid = p_dogid AND dj_date >= v_since
         ORDER BY dj_date DESC;
END;
$$;

ALTER TABLE ONLY public.dogtraininglog
    ADD CONSTRAINT dogtraininglog_pkey PRIMARY KEY (dtrnlog_id);

ALTER TABLE ONLY public.dogtraininglog
    ADD CONSTRAINT dogtraininglog_dog_training_key UNIQUE (dtrnlog_dogid, dtrnlog_trainingid);

ALTER TABLE ONLY public.dogtraininglog
    ADD CONSTRAINT dogtraininglog_completed_check CHECK (dtrnlog_completed IN (0, 1));

ALTER TABLE ONLY public.dogtraininglog
    ADD CONSTRAINT dogtraininglog_dogid_fkey FOREIGN KEY (dtrnlog_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogtraininglog
    ADD CONSTRAINT dogtraininglog_trainingid_fkey FOREIGN KEY (dtrnlog_trainingid) REFERENCES public.training(trn_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT reminders_pkey PRIMARY KEY (reminder_id);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT reminders_name_key UNIQUE (reminder_name);

ALTER TABLE ONLY public.dogreminder
    ADD CONSTRAINT dogreminder_pkey PRIMARY KEY (dogreminder_id);

ALTER TABLE ONLY public.dogreminder
    ADD CONSTRAINT dogreminder_dogid_fkey FOREIGN KEY (dogreminder_dogid)
    REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogreminder
    ADD CONSTRAINT dogreminder_reminderid_fkey FOREIGN KEY (dogreminder_reminderid)
    REFERENCES public.reminders(reminder_id) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE ONLY public.dogreminder
    ADD CONSTRAINT dogreminder_dailyactivityid_fkey FOREIGN KEY (dogreminder_dailyactivityid)
    REFERENCES public.dailyactivity(dact_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogreminder
    ADD CONSTRAINT dogreminder_trainingid_fkey FOREIGN KEY (dogreminder_trainingid)
    REFERENCES public.training(trn_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogreminder
    ADD CONSTRAINT dogreminder_medicationid_fkey FOREIGN KEY (dogreminder_medicationid)
    REFERENCES public.dogmedications(dogmed_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogreminderresponse
    ADD CONSTRAINT dogreminderresponse_pkey PRIMARY KEY
    (drr_dogreminderid, drr_occurrence, drr_userid);

ALTER TABLE ONLY public.dogreminderresponse
    ADD CONSTRAINT dogreminderresponse_response_check
    CHECK (drr_response IN ('done', 'not_done'));

ALTER TABLE ONLY public.dogreminderresponse
    ADD CONSTRAINT dogreminderresponse_reminderid_fkey FOREIGN KEY (drr_dogreminderid)
    REFERENCES public.dogreminder(dogreminder_id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE ONLY public.dogreminderresponse
    ADD CONSTRAINT dogreminderresponse_userid_fkey FOREIGN KEY (drr_userid)
    REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;

--
-- PostgreSQL database dump complete
--


