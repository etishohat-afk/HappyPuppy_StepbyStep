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

CREATE TYPE public.special_condition_category AS ENUM (
    'תזונתי',
    'רפואי'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: age; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.age (
    age_id integer NOT NULL,
    age_name character varying(30) NOT NULL,
    age_fromage integer NOT NULL,
    age_toage integer NOT NULL,
    age_fromagecalc numeric(5,2) NOT NULL,
    age_toagecalc numeric(5,2) NOT NULL,
    age_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: age_age_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.age_age_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: age_age_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.age_age_id_seq OWNED BY public.age.age_id;


--
-- Name: app_sessions; Type: TABLE; Schema: public; Owner: -
--

-- NOT IMPLEMENTED: the app_sessions table is commented out. No code uses it;
-- login sessions do not work yet. See docs/SESSIONS.md.
-- CREATE TABLE public.app_sessions (
--     token_hash text NOT NULL,
--     user_id integer NOT NULL,
--     expires_at timestamp with time zone NOT NULL,
--     created_at timestamp with time zone DEFAULT now() NOT NULL
-- );


--
-- Name: conditionrecommendations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conditionrecommendations (
    corec_id integer NOT NULL,
    corec_conditionid integer NOT NULL,
    corec_dietaryrestriction character varying(200),
    corec_activityrestriction text,
    corec_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX conditionrecommendations_condition_idx ON public.conditionrecommendations (corec_conditionid);


--
-- Name: conditionrecommendations_corec_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.conditionrecommendations_corec_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: conditionrecommendations_corec_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.conditionrecommendations_corec_id_seq OWNED BY public.conditionrecommendations.corec_id;


--
-- Name: dogmedications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dogmedications (
    dogmed_id integer NOT NULL,
    dogmed_dogid integer NOT NULL,
    dogmed_conditionid integer,
    dogmed_medication character varying(100),
    dogmed_frequency character varying(50),
    dogmed_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    dogmed_dosage numeric(8,2),
    dogmed_unit character varying(20),
    dogmed_startdt date,
    dogmed_enddt date,
    CONSTRAINT dogmedications_dogmed_dosage_check CHECK ((dogmed_dosage > (0)::numeric)),
    CONSTRAINT dogmedications_dates_check CHECK (((dogmed_enddt IS NULL) OR (dogmed_startdt IS NULL) OR (dogmed_enddt >= dogmed_startdt)))
);

CREATE INDEX dogmedications_dog_idx ON public.dogmedications (dogmed_dogid);
CREATE INDEX dogmedications_condition_idx ON public.dogmedications (dogmed_conditionid);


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
-- Name: dogrecommendation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dogrecommendation (
    dogrec_id integer NOT NULL,
    dogrec_dogid integer NOT NULL,
    dogrec_weight numeric(4,2),
    dogrec_foodid integer,
    dogrec_weightrec character varying(100),
    dogrec_specialconditionid integer,
    dogrec_spcfoodrec character varying(200),
    dogrec_spcactiverec text,
    dogrec_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX dogrecommendation_dog_idx ON public.dogrecommendation (dogrec_dogid);
CREATE INDEX dogrecommendation_food_idx ON public.dogrecommendation (dogrec_foodid);
CREATE INDEX dogrecommendation_condition_idx ON public.dogrecommendation (dogrec_specialconditionid);


--
-- Name: dogrecommendation_dogrec_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.dogrecommendation_dogrec_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: dogrecommendation_dogrec_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.dogrecommendation_dogrec_id_seq OWNED BY public.dogrecommendation.dogrec_id;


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
    dog_activitylevel smallint,
    CONSTRAINT dogs_dog_activitylevel_check CHECK (((dog_activitylevel >= 1) AND (dog_activitylevel <= 3))),
    CONSTRAINT dogs_dog_isactive_check CHECK ((dog_isactive = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_isfirst_check CHECK ((dog_isfirst = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_isspecialneeds_check CHECK ((dog_isspecialneeds = ANY (ARRAY[0, 1])))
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

CREATE TABLE public.dogsparams (
    doprm_id integer NOT NULL,
    doprm_type character varying(50) NOT NULL,
    doprm_subtype character varying(50),
    doprm_weightfrom numeric(4,2) NOT NULL,
    doprm_weightto numeric(4,2) NOT NULL,
    doprm_size character varying(20)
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

CREATE TABLE public.dogspecialneeds (
    dogspneed_id integer NOT NULL,
    dogspneed_dogid integer NOT NULL,
    dogspneed_conditionid integer NOT NULL,
    dogspneed_dignsdt timestamp without time zone,
    dogspneed_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX dogspecialneeds_condition_idx ON public.dogspecialneeds (dogspneed_conditionid);


--
-- Name: dogspecialneeds_dogspneed_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.dogspecialneeds_dogspneed_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: dogspecialneeds_dogspneed_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.dogspecialneeds_dogspneed_id_seq OWNED BY public.dogspecialneeds.dogspneed_id;


--
-- Name: foodrecommendation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.foodrecommendation (
    forec_id integer NOT NULL,
    forec_weightstid integer NOT NULL,
    forec_recommend character varying(100) NOT NULL,
    forec_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX foodrecommendation_weight_idx ON public.foodrecommendation (forec_weightstid);


--
-- Name: foodrecommendation_forec_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.foodrecommendation_forec_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: foodrecommendation_forec_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.foodrecommendation_forec_id_seq OWNED BY public.foodrecommendation.forec_id;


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
    per_obj character varying(30) NOT NULL,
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

CREATE TABLE public.specialconditions (
    spcon_id integer NOT NULL,
    spcon_name character varying(50) NOT NULL,
    spcon_category public.special_condition_category NOT NULL,
    spcon_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: specialconditions_spcon_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.specialconditions_spcon_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: specialconditions_spcon_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.specialconditions_spcon_id_seq OWNED BY public.specialconditions.spcon_id;


--
-- Name: userperson; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.userperson (
    usper_id integer NOT NULL,
    usper_user integer NOT NULL,
    usper_person integer NOT NULL,
    usper_updatedt timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX userperson_person_idx ON public.userperson (usper_person);


--
-- Name: userperson_usper_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.userperson_usper_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: userperson_usper_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.userperson_usper_id_seq OWNED BY public.userperson.usper_id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    user_id integer NOT NULL,
    user_name character varying(50) NOT NULL,
    user_phone character varying(10),
    user_email character varying(50) NOT NULL,
    user_msg smallint DEFAULT 0 NOT NULL,
    user_profile integer,
    user_person integer,
    user_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    user_password_hash character varying(128),
    user_password_salt character varying(64),
    CONSTRAINT users_user_msg_check CHECK ((user_msg = ANY (ARRAY[0, 1])))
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
-- Name: weight; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.weight (
    wgt_id integer NOT NULL,
    wgt_status character varying(10) NOT NULL,
    wgt_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    wgt_updateuser character varying(10) NOT NULL
);


--
-- Name: weight_wgt_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.weight_wgt_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: weight_wgt_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.weight_wgt_id_seq OWNED BY public.weight.wgt_id;


--
-- Name: activitytype; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activitytype (
    acttype_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    acttype_name character varying(30) NOT NULL UNIQUE,
    acttype_updatedt timestamp without time zone DEFAULT now() NOT NULL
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
-- Name: userconsent; Type: TABLE; Schema: public; Owner: -
--

-- One row per consent decision. A new row is added each time a user grants or
-- withdraws a consent; the latest row per user and type is the current state.
CREATE TABLE public.userconsent (
    cns_id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cns_userid integer NOT NULL,
    cns_type character varying(30) NOT NULL,
    cns_granted smallint NOT NULL,
    cns_version character varying(20) NOT NULL,
    cns_dt timestamp without time zone DEFAULT now() NOT NULL,
    cns_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT userconsent_cns_type_check CHECK (((cns_type)::text = ANY (ARRAY['data_collection'::text, 'location'::text, 'notifications'::text]))),
    CONSTRAINT userconsent_cns_granted_check CHECK ((cns_granted = ANY (ARRAY[0, 1])))
);

CREATE INDEX userconsent_user_type_dt_idx ON public.userconsent (cns_userid, cns_type, cns_dt);


--
-- Name: age age_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.age ALTER COLUMN age_id SET DEFAULT nextval('public.age_age_id_seq'::regclass);


--
-- Name: conditionrecommendations corec_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditionrecommendations ALTER COLUMN corec_id SET DEFAULT nextval('public.conditionrecommendations_corec_id_seq'::regclass);


--
-- Name: dogmedications dogmed_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications ALTER COLUMN dogmed_id SET DEFAULT nextval('public.dogmedications_dogmed_id_seq'::regclass);


--
-- Name: dogrecommendation dogrec_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogrecommendation ALTER COLUMN dogrec_id SET DEFAULT nextval('public.dogrecommendation_dogrec_id_seq'::regclass);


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

ALTER TABLE ONLY public.dogspecialneeds ALTER COLUMN dogspneed_id SET DEFAULT nextval('public.dogspecialneeds_dogspneed_id_seq'::regclass);


--
-- Name: foodrecommendation forec_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foodrecommendation ALTER COLUMN forec_id SET DEFAULT nextval('public.foodrecommendation_forec_id_seq'::regclass);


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

ALTER TABLE ONLY public.specialconditions ALTER COLUMN spcon_id SET DEFAULT nextval('public.specialconditions_spcon_id_seq'::regclass);


--
-- Name: userperson usper_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.userperson ALTER COLUMN usper_id SET DEFAULT nextval('public.userperson_usper_id_seq'::regclass);


--
-- Name: users user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN user_id SET DEFAULT nextval('public.users_user_id_seq'::regclass);


--
-- Name: weight wgt_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weight ALTER COLUMN wgt_id SET DEFAULT nextval('public.weight_wgt_id_seq'::regclass);


--
-- Data for Name: age; Type: TABLE DATA; Schema: public; Owner: -
--

-- 3 row(s) for public.age
INSERT INTO public.age (age_id, age_name, age_fromage, age_toage, age_fromagecalc, age_toagecalc, age_updatedt) VALUES ('1', 'גור 1-17 חודשים', '1', '17', '0.08', '1.42', '2026-11-15 19:28:54.718474');
INSERT INTO public.age (age_id, age_name, age_fromage, age_toage, age_fromagecalc, age_toagecalc, age_updatedt) VALUES ('2', 'בוגר 1.5 עד 8 שנים', '18', '96', '1.50', '8.00', '2026-11-15 19:28:54.891589');
INSERT INTO public.age (age_id, age_name, age_fromage, age_toage, age_fromagecalc, age_toagecalc, age_updatedt) VALUES ('3', 'מבוגר 8 שנים ומעלה', '97', '300', '8.08', '25.00', '2026-11-15 19:28:55.06138');


--
-- Data for Name: app_sessions; Type: TABLE DATA; Schema: public; Owner: -
--

-- NOT IMPLEMENTED: the app_sessions table is commented out. No code uses it;
-- login sessions do not work yet. See docs/SESSIONS.md.
-- COPY public.app_sessions (token_hash, user_id, expires_at, created_at) FROM stdin;
-- \.


--
-- Data for Name: conditionrecommendations; Type: TABLE DATA; Schema: public; Owner: -
--

-- 5 row(s) for public.conditionrecommendations
INSERT INTO public.conditionrecommendations (corec_id, corec_conditionid, corec_dietaryrestriction, corec_activityrestriction, corec_updatedt) VALUES ('1', '1', 'דורש מזון היפואלרגני נטול עוף', NULL, '2026-11-15 19:48:58.01298');
INSERT INTO public.conditionrecommendations (corec_id, corec_conditionid, corec_dietaryrestriction, corec_activityrestriction, corec_updatedt) VALUES ('2', '2', 'דורש פורמולת Grain-Free', NULL, '2026-11-15 19:48:58.18507');
INSERT INTO public.conditionrecommendations (corec_id, corec_conditionid, corec_dietaryrestriction, corec_activityrestriction, corec_updatedt) VALUES ('3', '3', 'הוספת תוספי תזונה למפרקים כמו Glucosamine', 'דורש הגבלה בפעילות גופנית והימנעות מקפיצות', '2026-11-15 19:48:58.351978');
INSERT INTO public.conditionrecommendations (corec_id, corec_conditionid, corec_dietaryrestriction, corec_activityrestriction, corec_updatedt) VALUES ('4', '4', 'מזון עשיר באומגה 3', 'דורש פעילות מותאמת הליכות קצרות', '2026-11-15 19:48:58.530941');
INSERT INTO public.conditionrecommendations (corec_id, corec_conditionid, corec_dietaryrestriction, corec_activityrestriction, corec_updatedt) VALUES ('5', '5', 'מחייב הקפדה על שעות האכלה קבועות ואיזון פחמימות', NULL, '2026-11-15 19:48:58.73011');


--
-- Data for Name: dogmedications; Type: TABLE DATA; Schema: public; Owner: -
--

-- 1 row(s) for public.dogmedications
INSERT INTO public.dogmedications (dogmed_id, dogmed_dogid, dogmed_conditionid, dogmed_medication, dogmed_frequency, dogmed_updatedt, dogmed_dosage, dogmed_unit, dogmed_startdt) VALUES ('1', '1', '3', 'Glucosamine', '4 פעמים ביום', '2026-11-15 20:02:46.505437', '500', 'mg', '2026-10-30');


--
-- Data for Name: dogrecommendation; Type: TABLE DATA; Schema: public; Owner: -
--

-- 3 row(s) for public.dogrecommendation
INSERT INTO public.dogrecommendation (dogrec_id, dogrec_dogid, dogrec_weight, dogrec_foodid, dogrec_weightrec, dogrec_specialconditionid, dogrec_spcfoodrec, dogrec_spcactiverec, dogrec_updatedt) VALUES ('1', '1', '35.00', '3', 'יש להתחיל האכלה במזון מופחת שומן', NULL, NULL, NULL, '2026-11-15 20:02:45.910481');
INSERT INTO public.dogrecommendation (dogrec_id, dogrec_dogid, dogrec_weight, dogrec_foodid, dogrec_weightrec, dogrec_specialconditionid, dogrec_spcfoodrec, dogrec_spcactiverec, dogrec_updatedt) VALUES ('2', '1', NULL, NULL, NULL, '3', 'הוספת תוספי תזונה למפרקים כמו Glucosamine', 'דורש הגבלה בפעילות גופנית והימנעות מקפיצות', '2026-11-15 20:02:46.084936');
INSERT INTO public.dogrecommendation (dogrec_id, dogrec_dogid, dogrec_weight, dogrec_foodid, dogrec_weightrec, dogrec_specialconditionid, dogrec_spcfoodrec, dogrec_spcactiverec, dogrec_updatedt) VALUES ('3', '1', NULL, NULL, NULL, '1', 'דורש מזון היפואלרגני נטול עוף', NULL, '2026-11-15 20:02:46.255002');


--
-- Data for Name: dogs; Type: TABLE DATA; Schema: public; Owner: -
--

-- 1 row(s) for public.dogs
INSERT INTO public.dogs (dog_id, dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst, dog_isspecialneeds, dog_isactive, dog_updatedt, dog_activitylevel) VALUES ('1', '1', 'לאקי', '4', '35.00', '2018-01-01', '0', '1', '1', '2026-11-15 20:02:45.370755', '2');


--
-- Data for Name: dogsparams; Type: TABLE DATA; Schema: public; Owner: -
--

-- 22 row(s) for public.dogsparams
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('1', 'פודל', 'טוי', '2.00', '4.00', 'זעיר');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('2', 'פודל', 'ננסי', '4.00', '8.00', 'קטן');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('3', 'פודל', 'בינוני', '8.00', '15.00', 'בינוני');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('4', 'פודל', 'ענק סטנדרטי', '18.00', '32.00', 'גדול');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('5', 'שנאוצר', 'ננסי', '5.00', '9.00', 'קטן');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('6', 'שנאוצר', 'בינוני', '14.00', '20.00', 'בינוני');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('7', 'שנאוצר', 'ענק', '25.00', '47.00', 'גדול');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('8', 'תחש', 'ננסי', '3.50', '5.00', 'קטן');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('9', 'תחש', 'סטנדרטי', '7.00', '14.00', 'בינוני');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('10', 'צ''יוואווה', 'קצר שיער', '1.50', '3.00', 'זעיר');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('11', 'צ''יוואווה', 'ארוך שיער', '1.50', '3.00', 'זעיר');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('12', 'ביגל', 'קטן עד 13 אינץ', '7.00', '11.00', 'קטן');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('13', 'ביגל', '13-15 אינץ', '9.00', '15.00', 'בינוני');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('14', 'שפיץ גרמני', 'קטן Klein', '3.00', '5.00', 'קטן');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('15', 'שפיץ גרמני', 'בינוני Mittel', '7.00', '11.00', 'קטן');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('16', 'שפיץ גרמני', 'גדול Gross', '15.00', '22.00', 'בינוני');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('17', 'לברדור רטריבר', 'ללא תת-סוג רשמי', '25.00', '36.00', 'גדול');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('18', 'גולדן רטריבר', 'ללא תת-סוג רשמי', '25.00', '34.00', 'גדול');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('19', 'רועה גרמני', 'פרווה קצרה רגילה', '22.00', '40.00', 'גדול');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('20', 'רועה גרמני', 'פרווה ארוכה', '22.00', '40.00', 'גדול');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('21', 'בורדר קולי', 'פרווה חלקה', '12.00', '20.00', 'בינוני');
INSERT INTO public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) VALUES ('22', 'בורדר קולי', 'פרווה ארוכה', '12.00', '20.00', 'בינוני');


--
-- Data for Name: dogspecialneeds; Type: TABLE DATA; Schema: public; Owner: -
--

-- 2 row(s) for public.dogspecialneeds
INSERT INTO public.dogspecialneeds (dogspneed_id, dogspneed_dogid, dogspneed_conditionid, dogspneed_dignsdt, dogspneed_updatedt) VALUES ('1', '1', '3', '2026-10-30 00:00:00', '2026-11-15 20:02:45.54867');
INSERT INTO public.dogspecialneeds (dogspneed_id, dogspneed_dogid, dogspneed_conditionid, dogspneed_dignsdt, dogspneed_updatedt) VALUES ('2', '1', '1', '2026-10-31 00:00:00', '2026-11-15 20:02:45.732587');


--
-- Data for Name: foodrecommendation; Type: TABLE DATA; Schema: public; Owner: -
--

-- 3 row(s) for public.foodrecommendation
INSERT INTO public.foodrecommendation (forec_id, forec_weightstid, forec_recommend, forec_updatedt) VALUES ('1', '1', 'יש להתחיל האכלה במזון עתיר שומן', '2026-11-15 19:48:56.648937');
INSERT INTO public.foodrecommendation (forec_id, forec_weightstid, forec_recommend, forec_updatedt) VALUES ('2', '2', 'המשך/י בהאכלה כפי שעשית עד היום', '2026-11-15 19:48:56.819968');
INSERT INTO public.foodrecommendation (forec_id, forec_weightstid, forec_recommend, forec_updatedt) VALUES ('3', '3', 'יש להתחיל האכלה במזון מופחת שומן', '2026-11-15 19:48:56.990961');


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
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('1', 'מסך ראשי', 'מסך', '2', NULL, '2026-11-15 19:48:58.905938');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('2', 'תפריט ראשי', 'תפריט', '1', NULL, '2026-11-15 19:48:59.0759');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('3', 'הכנס כאורח', 'מסך', '2', NULL, '2026-11-15 19:48:59.248');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('4', 'הרשם', 'מסך', '2', NULL, '2026-11-15 19:48:59.411183');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('5', 'הכנס לחשבון', 'מסך', '2', NULL, '2026-11-15 19:48:59.585007');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('6', 'אודות', 'מסך', '2', NULL, '2026-11-15 19:49:00.143027');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('7', 'תמיכה', 'מסך', '2', NULL, '2026-11-15 19:49:00.314086');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('8', 'שם משתמש', 'תיבת טקסט', '3', '1', '2026-11-15 19:49:00.545034');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('10', 'מספר טלפון', 'תיבת טקסט', '3', '1', '2026-11-15 19:49:00.891017');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('11', 'דואל', 'תיבת טקסט', '3', '1', '2026-11-15 19:49:01.072085');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('12', 'שם כלב', 'תיבת טקסט', '3', '1', '2026-11-15 19:49:01.237027');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('13', 'סוג כלב', 'רשימה', '4', '1', '2026-11-15 19:49:01.405174');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('14', 'תת סוג הכלב', 'רשימה', '4', '1', '2026-11-15 19:49:01.579065');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('15', 'גיל הכלב', 'תאריך', '9', '1', '2026-11-15 19:49:01.747932');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('16', 'משקל הכלב', 'תיבת טקסט', '3', '1', '2026-11-15 19:49:01.915973');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('17', 'כלב ראשון', 'כפתור בחירה יחידה', '5', '1', '2026-11-15 19:49:02.088195');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('18', 'האם רגישויות וצרכים מיוחדים', 'כפתור בחירה יחידה', '5', '1', '2026-11-15 19:49:02.255697');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('19', 'רגישויות וצרכים מיוחדים', 'תיבות בחירה מרובה', '6', '0', '2026-11-15 19:49:02.425578');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('20', 'קבלת הודעות', 'כפתור בחירה יחידה', '5', '1', '2026-11-15 19:49:02.594991');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('21', 'עדכון פרופיל', 'מסך', '2', '0', '2026-11-15 19:49:02.764966');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('22', 'עדכון שם תרופה', 'תיבת טקסט', '3', '0', '2026-11-15 19:49:02.936856');
INSERT INTO public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) VALUES ('23', 'עדכון מינון תרופה', 'רשימה', '4', '0', '2026-11-15 19:49:03.106629');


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

-- 5 row(s) for public.specialconditions
INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt) VALUES ('1', 'אלרגיה לעוף', 'תזונתי', '2026-11-15 19:48:57.161997');
INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt) VALUES ('2', 'רגישות לדגנים Grain Intolerance', 'תזונתי', '2026-11-15 19:48:57.330902');
INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt) VALUES ('3', 'שבר באגן או שיקום אורטופדי', 'רפואי', '2026-11-15 19:48:57.503911');
INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt) VALUES ('4', 'דלקת פרקים Arthritis Hip Dysplasia', 'רפואי', '2026-11-15 19:48:57.672992');
INSERT INTO public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt) VALUES ('5', 'סוכרת כלבים Canine Diabetes', 'רפואי', '2026-11-15 19:48:57.840904');


--
-- Data for Name: userperson; Type: TABLE DATA; Schema: public; Owner: -
--

-- 1 row(s) for public.userperson
INSERT INTO public.userperson (usper_id, usper_user, usper_person, usper_updatedt) VALUES ('1', '1', '3', '2026-11-01 00:00:00');


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

-- 1 row(s) for public.users
INSERT INTO public.users (user_id, user_name, user_phone, user_email, user_msg, user_profile, user_person, user_updatedt, user_password_hash, user_password_salt) VALUES ('1', 'מיכל ישראלי', '0502225555', 'Michal@gmail.com', '1', '2', '3', '2026-11-15 20:02:44.966449', 'd2eee7ee4be4344f6a3a8824b3f5a88b11cbd49ac09ad389af4ca36b08d9887fee05a4776e18c98eb99cd6be6f5c9e27e27c361832f91a413307664cc01a2be8', '9394f9b59dac16ea0600980a4bdfe9f2');


--
-- Data for Name: weight; Type: TABLE DATA; Schema: public; Owner: -
--

-- 3 row(s) for public.weight
INSERT INTO public.weight (wgt_id, wgt_status, wgt_updatedt, wgt_updateuser) VALUES ('1', 'תת משקל', '2026-11-15 19:48:56.12963', 'system');
INSERT INTO public.weight (wgt_id, wgt_status, wgt_updatedt, wgt_updateuser) VALUES ('2', 'משקל תקין', '2026-11-15 19:48:56.301635', 'system');
INSERT INTO public.weight (wgt_id, wgt_status, wgt_updatedt, wgt_updateuser) VALUES ('3', 'משקל עודף', '2026-11-15 19:48:56.485953', 'system');


--
-- Data for Name: activitytype; Type: TABLE DATA; Schema: public; Owner: -
--

-- 5 row(s) for public.activitytype
INSERT INTO public.activitytype (acttype_name) VALUES ('האכלה');
INSERT INTO public.activitytype (acttype_name) VALUES ('הליכה');
INSERT INTO public.activitytype (acttype_name) VALUES ('שקילה');
INSERT INTO public.activitytype (acttype_name) VALUES ('טיפול');
INSERT INTO public.activitytype (acttype_name) VALUES ('חיסון');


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

-- Activity journal 2026-11-20 .. 2026-12-03: two feedings and a walk a day, a weighing on Sundays,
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
SELECT 1, t.acttype_id, d + make_interval(hours => 9), NULL, 1
  FROM generate_series('2026-11-20'::timestamp, '2026-12-03'::timestamp, interval '1 day') AS d
  JOIN public.activitytype t ON t.acttype_name = 'שקילה'
 WHERE extract(dow FROM d) = 0
UNION ALL
SELECT 1, t.acttype_id, '2026-11-25 10:30', 'בדיקה אצל הווטרינר, המפרקים במעקב', 1
  FROM public.activitytype t WHERE t.acttype_name = 'טיפול'
UNION ALL
SELECT 1, t.acttype_id, '2026-11-28 11:00', 'חיסון שנתי', 1
  FROM public.activitytype t WHERE t.acttype_name = 'חיסון';


--
-- Data for Name: userconsent; Type: TABLE DATA; Schema: public; Owner: -
--

-- 1 row(s) for public.userconsent (Michal has user_msg = 1, so she opted in to notifications)
INSERT INTO public.userconsent (cns_userid, cns_type, cns_granted, cns_version, cns_dt) VALUES ('1', 'notifications', '1', 'v1', '2026-11-15 20:02:44.966449');


--
-- Name: age_age_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.age_age_id_seq', 3, true);


--
-- Name: conditionrecommendations_corec_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.conditionrecommendations_corec_id_seq', 5, true);


--
-- Name: dogmedications_dogmed_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dogmedications_dogmed_id_seq', 1, true);


--
-- Name: dogrecommendation_dogrec_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dogrecommendation_dogrec_id_seq', 3, true);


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

SELECT pg_catalog.setval('public.dogspecialneeds_dogspneed_id_seq', 2, true);


--
-- Name: foodrecommendation_forec_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.foodrecommendation_forec_id_seq', 3, true);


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

SELECT pg_catalog.setval('public.specialconditions_spcon_id_seq', 5, true);


--
-- Name: userperson_usper_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.userperson_usper_id_seq', 1, true);


--
-- Name: users_user_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_user_id_seq', 1, true);


--
-- Name: weight_wgt_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.weight_wgt_id_seq', 3, true);


--
-- Name: age age_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.age
    ADD CONSTRAINT age_pkey PRIMARY KEY (age_id);


--
-- Name: app_sessions app_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

-- NOT IMPLEMENTED: the app_sessions table is commented out. No code uses it;
-- login sessions do not work yet. See docs/SESSIONS.md.
-- ALTER TABLE ONLY public.app_sessions
--     ADD CONSTRAINT app_sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: conditionrecommendations conditionrecommendations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditionrecommendations
    ADD CONSTRAINT conditionrecommendations_pkey PRIMARY KEY (corec_id);


--
-- Name: dogmedications dogmedications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications
    ADD CONSTRAINT dogmedications_pkey PRIMARY KEY (dogmed_id);


--
-- Name: dogrecommendation dogrecommendation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogrecommendation
    ADD CONSTRAINT dogrecommendation_pkey PRIMARY KEY (dogrec_id);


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

ALTER TABLE ONLY public.dogspecialneeds
    ADD CONSTRAINT dogspecialneeds_dogspneed_dogid_dogspneed_conditionid_key UNIQUE (dogspneed_dogid, dogspneed_conditionid);


--
-- Name: dogspecialneeds dogspecialneeds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogspecialneeds
    ADD CONSTRAINT dogspecialneeds_pkey PRIMARY KEY (dogspneed_id);


--
-- Name: foodrecommendation foodrecommendation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foodrecommendation
    ADD CONSTRAINT foodrecommendation_pkey PRIMARY KEY (forec_id);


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

ALTER TABLE ONLY public.specialconditions
    ADD CONSTRAINT specialconditions_pkey PRIMARY KEY (spcon_id);


--
-- Name: userperson userperson_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.userperson
    ADD CONSTRAINT userperson_pkey PRIMARY KEY (usper_id);


--
-- Name: userperson userperson_usper_user_usper_person_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.userperson
    ADD CONSTRAINT userperson_usper_user_usper_person_key UNIQUE (usper_user, usper_person);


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
-- Name: weight weight_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weight
    ADD CONSTRAINT weight_pkey PRIMARY KEY (wgt_id);


--
-- Name: app_sessions app_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

-- NOT IMPLEMENTED: the app_sessions table is commented out. No code uses it;
-- login sessions do not work yet. See docs/SESSIONS.md.
-- ALTER TABLE ONLY public.app_sessions
--     ADD CONSTRAINT app_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: conditionrecommendations conditionrecommendations_corec_conditionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditionrecommendations
    ADD CONSTRAINT conditionrecommendations_corec_conditionid_fkey FOREIGN KEY (corec_conditionid) REFERENCES public.specialconditions(spcon_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogmedications dogmedications_dogmed_conditionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications
    ADD CONSTRAINT dogmedications_dogmed_conditionid_fkey FOREIGN KEY (dogmed_conditionid) REFERENCES public.specialconditions(spcon_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogmedications dogmedications_dogmed_dogid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications
    ADD CONSTRAINT dogmedications_dogmed_dogid_fkey FOREIGN KEY (dogmed_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: dogrecommendation dogrecommendation_dogrec_dogid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogrecommendation
    ADD CONSTRAINT dogrecommendation_dogrec_dogid_fkey FOREIGN KEY (dogrec_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: dogrecommendation dogrecommendation_dogrec_foodid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogrecommendation
    ADD CONSTRAINT dogrecommendation_dogrec_foodid_fkey FOREIGN KEY (dogrec_foodid) REFERENCES public.foodrecommendation(forec_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogrecommendation dogrecommendation_dogrec_specialconditionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogrecommendation
    ADD CONSTRAINT dogrecommendation_dogrec_specialconditionid_fkey FOREIGN KEY (dogrec_specialconditionid) REFERENCES public.specialconditions(spcon_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogs dogs_dog_owner_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogs
    ADD CONSTRAINT dogs_dog_owner_fkey FOREIGN KEY (dog_owner) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: dogs dogs_dog_type_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogs
    ADD CONSTRAINT dogs_dog_type_fkey FOREIGN KEY (dog_type) REFERENCES public.dogsparams(doprm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogspecialneeds dogspecialneeds_dogspneed_conditionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogspecialneeds
    ADD CONSTRAINT dogspecialneeds_dogspneed_conditionid_fkey FOREIGN KEY (dogspneed_conditionid) REFERENCES public.specialconditions(spcon_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogspecialneeds dogspecialneeds_dogspneed_dogid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogspecialneeds
    ADD CONSTRAINT dogspecialneeds_dogspneed_dogid_fkey FOREIGN KEY (dogspneed_dogid) REFERENCES public.dogs(dog_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: foodrecommendation foodrecommendation_forec_weightstid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foodrecommendation
    ADD CONSTRAINT foodrecommendation_forec_weightstid_fkey FOREIGN KEY (forec_weightstid) REFERENCES public.weight(wgt_id) ON UPDATE CASCADE ON DELETE RESTRICT;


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
-- Name: userperson userperson_usper_person_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.userperson
    ADD CONSTRAINT userperson_usper_person_fkey FOREIGN KEY (usper_person) REFERENCES public.person(prs_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: userperson userperson_usper_user_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.userperson
    ADD CONSTRAINT userperson_usper_user_fkey FOREIGN KEY (usper_user) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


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
-- Name: userconsent userconsent_cns_userid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.userconsent
    ADD CONSTRAINT userconsent_cns_userid_fkey FOREIGN KEY (cns_userid) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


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

-- Deletes one user and all of their data (dogs, medications, logs, consents and so on cascade),
-- and logs the id. Returns false if the user was already gone.
CREATE FUNCTION public.erase_user(p_user_id integer)
RETURNS boolean
LANGUAGE plpgsql AS $$
DECLARE
    v_deleted integer;
BEGIN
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
    DELETE FROM public.users
     WHERE user_id IN (SELECT ers_userid FROM public.erasurerequest);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;


--
-- Activity level and plan matching (spec 5.1.2)
-- dogs.dog_activitylevel: 1 = low, 2 = medium, 3 = high.
-- The age band is not stored. It is worked out from dog_birthdate (view dogplan below).
-- The texts are general placeholders and may be replaced later.
--

CREATE TABLE public.planrecommendation (
    plan_ageid integer NOT NULL REFERENCES public.age(age_id) ON UPDATE CASCADE ON DELETE CASCADE,
    plan_activitylevel smallint NOT NULL,
    plan_text text NOT NULL,
    plan_updatedt timestamp without time zone DEFAULT now() NOT NULL,
    PRIMARY KEY (plan_ageid, plan_activitylevel),
    CONSTRAINT planrecommendation_plan_activitylevel_check CHECK (plan_activitylevel BETWEEN 1 AND 3)
);

INSERT INTO public.planrecommendation (plan_ageid, plan_activitylevel, plan_text) VALUES
    (1, 1, 'גור פעיל מעט: 3-4 ארוחות קטנות ביום של מזון גורים, טיולים קצרים ומשחק עדין. אל תעמיסו על המפרקים בגיל הצמיחה.'),
    (1, 2, 'גור בפעילות בינונית: 3 ארוחות ביום של מזון גורים, טיולים יומיים קצרים ומשחק. עקבו אחר המשקל מדי שבוע.'),
    (1, 3, 'גור פעיל מאוד: 3-4 ארוחות ביום של מזון גורים עתיר אנרגיה ומים זמינים תמיד. הקפידו על מנוחה בין פעילויות ועל אימון עדין, בלי ריצה ממושכת.'),
    (2, 1, 'בוגר פעיל מעט: 2 ארוחות ביום במנה מדודה, מזון בקלוריות מתונות. הוסיפו טיול יומי כדי למנוע עלייה במשקל.'),
    (2, 2, 'בוגר בפעילות בינונית: 2 ארוחות ביום של מזון בוגרים מאוזן וטיול יומי של 30-60 דקות.'),
    (2, 3, 'בוגר פעיל מאוד: 2 ארוחות ביום של מזון עתיר חלבון ואנרגיה, מים בשפע וטיולים ארוכים או ריצה. התאימו את המנה לעומס.'),
    (3, 1, 'מבוגר פעיל מעט: 2 ארוחות קטנות ביום של מזון למבוגרים בקלוריות מופחתות, וטיולים קצרים ורגועים. עקבו אחר המשקל.'),
    (3, 2, 'מבוגר בפעילות בינונית: 2 ארוחות ביום של מזון למבוגרים עם תמיכה במפרקים, וטיולים קצרים עד בינוניים. מומלצת בדיקה אצל וטרינר פעמיים בשנה.'),
    (3, 3, 'מבוגר פעיל: 2 ארוחות ביום של מזון איכותי עם תמיכה במפרקים, פעילות מתונה עם הפסקות מנוחה והימנעות מקפיצות. מומלץ להתייעץ עם וטרינר על העומס.');

-- One row per dog: its age in months, its age band, its activity level and the matching plan text.
-- age_id and plan_text are NULL if the dog is under 1 month old or has no activity level yet.
CREATE VIEW public.dogplan AS
SELECT d.dog_id,
       d.dog_activitylevel,
       m.age_months,
       a.age_id,
       a.age_name,
       p.plan_text
  FROM public.dogs d
 CROSS JOIN LATERAL (
       SELECT (date_part('year', age(current_date, d.dog_birthdate)) * 12
             + date_part('month', age(current_date, d.dog_birthdate)))::integer AS age_months
 ) m
  LEFT JOIN public.age a
    ON m.age_months BETWEEN a.age_fromage AND a.age_toage
  LEFT JOIN public.planrecommendation p
    ON p.plan_ageid = a.age_id AND p.plan_activitylevel = d.dog_activitylevel;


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


--
-- PostgreSQL database dump complete
--


