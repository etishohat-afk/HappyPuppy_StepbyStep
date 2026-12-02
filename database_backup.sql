--
-- PostgreSQL database dump
--

\restrict BxciwBcnemXFGgKtRC2qfcj9xyKWqMuWWVrQkfmIcGjHMDw8fc0WcApRi6QNFIC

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
    '╫¬╫צ╫ץ╫á╫¬╫ש',
    '╫¿╫ñ╫ץ╫נ╫ש'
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
--     user_id bigint NOT NULL,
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
    dogmed_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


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
    dogrec_specilcoid integer,
    dogrec_spcfoodrec character varying(200),
    dogrec_spcactiverec text,
    dogrec_updatedt timestamp without time zone DEFAULT now() NOT NULL
);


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
    CONSTRAINT dogs_dog_isactive_check CHECK ((dog_isactive = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_isfirst_check CHECK ((dog_isfirst = ANY (ARRAY[0, 1]))),
    CONSTRAINT dogs_dog_isspecialneeds_check CHECK ((dog_isspecialneeds = ANY (ARRAY[0, 1])))
);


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
    id bigint NOT NULL,
    user_password_hash character varying(128),
    user_password_salt character varying(64),
    CONSTRAINT users_user_msg_check CHECK ((user_msg = ANY (ARRAY[0, 1])))
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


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
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: weight wgt_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weight ALTER COLUMN wgt_id SET DEFAULT nextval('public.weight_wgt_id_seq'::regclass);


--
-- Data for Name: age; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.age (age_id, age_name, age_fromage, age_toage, age_fromagecalc, age_toagecalc, age_updatedt) FROM stdin;
1	╫ע╫ץ╫¿ 1-17 ╫ק╫ץ╫ף╫⌐╫ש╫¥	1	17	0.08	1.42	2026-11-15 19:28:54.718474
2	╫ס╫ץ╫ע╫¿ 1.5 ╫ó╫ף 8 ╫⌐╫á╫ש╫¥	18	96	1.50	8.00	2026-11-15 19:28:54.891589
3	╫₧╫ס╫ץ╫ע╫¿ 8 ╫⌐╫á╫ש╫¥ ╫ץ╫₧╫ó╫£╫פ	97	300	8.08	25.00	2026-11-15 19:28:55.06138
\.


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

COPY public.conditionrecommendations (corec_id, corec_conditionid, corec_dietaryrestriction, corec_activityrestriction, corec_updatedt) FROM stdin;
1	1	╫ף╫ץ╫¿╫⌐ ╫₧╫צ╫ץ╫ƒ ╫פ╫ש╫ñ╫ץ╫נ╫£╫¿╫ע╫á╫ש ╫á╫ר╫ץ╫£ ╫ó╫ץ╫ú	\N	2026-11-15 19:48:58.01298
2	2	╫ף╫ץ╫¿╫⌐ ╫ñ╫ץ╫¿╫₧╫ץ╫£╫¬ Grain-Free	\N	2026-11-15 19:48:58.18507
3	3	╫פ╫ץ╫í╫ñ╫¬ ╫¬╫ץ╫í╫ñ╫ש ╫¬╫צ╫ץ╫á╫פ ╫£╫₧╫ñ╫¿╫º╫ש╫¥ ╫¢╫₧╫ץ Glucosamine	╫ף╫ץ╫¿╫⌐ ╫פ╫ע╫ס╫£╫פ ╫ס╫ñ╫ó╫ש╫£╫ץ╫¬ ╫ע╫ץ╫ñ╫á╫ש╫¬ ╫ץ╫פ╫ש╫₧╫á╫ó╫ץ╫¬ ╫₧╫º╫ñ╫ש╫ª╫ץ╫¬	2026-11-15 19:48:58.351978
4	4	╫₧╫צ╫ץ╫ƒ ╫ó╫⌐╫ש╫¿ ╫ס╫נ╫ץ╫₧╫ע╫פ 3	╫ף╫ץ╫¿╫⌐ ╫ñ╫ó╫ש╫£╫ץ╫¬ ╫₧╫ץ╫¬╫נ╫₧╫¬ ╫פ╫£╫ש╫¢╫ץ╫¬ ╫º╫ª╫¿╫ץ╫¬	2026-11-15 19:48:58.530941
5	5	╫₧╫ק╫ש╫ש╫ס ╫פ╫º╫ñ╫ף╫פ ╫ó╫£ ╫⌐╫ó╫ץ╫¬ ╫פ╫נ╫¢╫£╫פ ╫º╫ס╫ץ╫ó╫ץ╫¬ ╫ץ╫נ╫ש╫צ╫ץ╫ƒ ╫ñ╫ק╫₧╫ש╫₧╫ץ╫¬	\N	2026-11-15 19:48:58.73011
\.


--
-- Data for Name: dogmedications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dogmedications (dogmed_id, dogmed_dogid, dogmed_conditionid, dogmed_medication, dogmed_frequency, dogmed_updatedt) FROM stdin;
1	1	3	Glucosamine	4 ╫ñ╫ó╫₧╫ש╫¥ ╫ס╫ש╫ץ╫¥	2026-11-15 20:02:46.505437
\.


--
-- Data for Name: dogrecommendation; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dogrecommendation (dogrec_id, dogrec_dogid, dogrec_weight, dogrec_foodid, dogrec_weightrec, dogrec_specilcoid, dogrec_spcfoodrec, dogrec_spcactiverec, dogrec_updatedt) FROM stdin;
1	1	35.00	3	╫ש╫⌐ ╫£╫פ╫¬╫ק╫ש╫£ ╫פ╫נ╫¢╫£╫פ ╫ס╫₧╫צ╫ץ╫ƒ ╫₧╫ץ╫ñ╫ק╫¬ ╫⌐╫ץ╫₧╫ƒ	\N	\N	\N	2026-11-15 20:02:45.910481
2	1	\N	\N	\N	3	╫פ╫ץ╫í╫ñ╫¬ ╫¬╫ץ╫í╫ñ╫ש ╫¬╫צ╫ץ╫á╫פ ╫£╫₧╫ñ╫¿╫º╫ש╫¥ ╫¢╫₧╫ץ Glucosamine	╫ף╫ץ╫¿╫⌐ ╫פ╫ע╫ס╫£╫פ ╫ס╫ñ╫ó╫ש╫£╫ץ╫¬ ╫ע╫ץ╫ñ╫á╫ש╫¬ ╫ץ╫פ╫ש╫₧╫á╫ó╫ץ╫¬ ╫₧╫º╫ñ╫ש╫ª╫ץ╫¬	2026-11-15 20:02:46.084936
3	1	\N	\N	\N	1	╫ף╫ץ╫¿╫⌐ ╫₧╫צ╫ץ╫ƒ ╫פ╫ש╫ñ╫ץ╫נ╫£╫¿╫ע╫á╫ש ╫á╫ר╫ץ╫£ ╫ó╫ץ╫ú	\N	2026-11-15 20:02:46.255002
\.


--
-- Data for Name: dogs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dogs (dog_id, dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst, dog_isspecialneeds, dog_isactive, dog_updatedt) FROM stdin;
1	1	╫£╫נ╫º╫ש	4	35.00	2018-01-01	0	1	1	2026-11-15 20:02:45.370755
\.


--
-- Data for Name: dogsparams; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dogsparams (doprm_id, doprm_type, doprm_subtype, doprm_weightfrom, doprm_weightto, doprm_size) FROM stdin;
1	╫ñ╫ץ╫ף╫£	╫ר╫ץ╫ש	2.00	4.00	╫צ╫ó╫ש╫¿
2	╫ñ╫ץ╫ף╫£	╫á╫á╫í╫ש	4.00	8.00	╫º╫ר╫ƒ
3	╫ñ╫ץ╫ף╫£	╫ס╫ש╫á╫ץ╫á╫ש	8.00	15.00	╫ס╫ש╫á╫ץ╫á╫ש
4	╫ñ╫ץ╫ף╫£	╫ó╫á╫º ╫í╫ר╫á╫ף╫¿╫ר╫ש	18.00	32.00	╫ע╫ף╫ץ╫£
5	╫⌐╫á╫נ╫ץ╫ª╫¿	╫á╫á╫í╫ש	5.00	9.00	╫º╫ר╫ƒ
6	╫⌐╫á╫נ╫ץ╫ª╫¿	╫ס╫ש╫á╫ץ╫á╫ש	14.00	20.00	╫ס╫ש╫á╫ץ╫á╫ש
7	╫⌐╫á╫נ╫ץ╫ª╫¿	╫ó╫á╫º	25.00	47.00	╫ע╫ף╫ץ╫£
8	╫¬╫ק╫⌐	╫á╫á╫í╫ש	3.50	5.00	╫º╫ר╫ƒ
9	╫¬╫ק╫⌐	╫í╫ר╫á╫ף╫¿╫ר╫ש	7.00	14.00	╫ס╫ש╫á╫ץ╫á╫ש
10	╫ª'╫ש╫ץ╫ץ╫נ╫ץ╫ץ╫פ	╫º╫ª╫¿ ╫⌐╫ש╫ó╫¿	1.50	3.00	╫צ╫ó╫ש╫¿
11	╫ª'╫ש╫ץ╫ץ╫נ╫ץ╫ץ╫פ	╫נ╫¿╫ץ╫ת ╫⌐╫ש╫ó╫¿	1.50	3.00	╫צ╫ó╫ש╫¿
12	╫ס╫ש╫ע╫£	╫º╫ר╫ƒ ╫ó╫ף 13 ╫נ╫ש╫á╫Ñ	7.00	11.00	╫º╫ר╫ƒ
13	╫ס╫ש╫ע╫£	13-15 ╫נ╫ש╫á╫Ñ	9.00	15.00	╫ס╫ש╫á╫ץ╫á╫ש
14	╫⌐╫ñ╫ש╫Ñ ╫ע╫¿╫₧╫á╫ש	╫º╫ר╫ƒ Klein	3.00	5.00	╫º╫ר╫ƒ
15	╫⌐╫ñ╫ש╫Ñ ╫ע╫¿╫₧╫á╫ש	╫ס╫ש╫á╫ץ╫á╫ש Mittel	7.00	11.00	╫º╫ר╫ƒ
16	╫⌐╫ñ╫ש╫Ñ ╫ע╫¿╫₧╫á╫ש	╫ע╫ף╫ץ╫£ Gross	15.00	22.00	╫ס╫ש╫á╫ץ╫á╫ש
17	╫£╫ס╫¿╫ף╫ץ╫¿ ╫¿╫ר╫¿╫ש╫ס╫¿	╫£╫£╫נ ╫¬╫¬-╫í╫ץ╫ע ╫¿╫⌐╫₧╫ש	25.00	36.00	╫ע╫ף╫ץ╫£
18	╫ע╫ץ╫£╫ף╫ƒ ╫¿╫ר╫¿╫ש╫ס╫¿	╫£╫£╫נ ╫¬╫¬-╫í╫ץ╫ע ╫¿╫⌐╫₧╫ש	25.00	34.00	╫ע╫ף╫ץ╫£
19	╫¿╫ץ╫ó╫פ ╫ע╫¿╫₧╫á╫ש	╫ñ╫¿╫ץ╫ץ╫פ ╫º╫ª╫¿╫פ ╫¿╫ע╫ש╫£╫פ	22.00	40.00	╫ע╫ף╫ץ╫£
20	╫¿╫ץ╫ó╫פ ╫ע╫¿╫₧╫á╫ש	╫ñ╫¿╫ץ╫ץ╫פ ╫נ╫¿╫ץ╫¢╫פ	22.00	40.00	╫ע╫ף╫ץ╫£
21	╫ס╫ץ╫¿╫ף╫¿ ╫º╫ץ╫£╫ש	╫ñ╫¿╫ץ╫ץ╫פ ╫ק╫£╫º╫פ	12.00	20.00	╫ס╫ש╫á╫ץ╫á╫ש
22	╫ס╫ץ╫¿╫ף╫¿ ╫º╫ץ╫£╫ש	╫ñ╫¿╫ץ╫ץ╫פ ╫נ╫¿╫ץ╫¢╫פ	12.00	20.00	╫ס╫ש╫á╫ץ╫á╫ש
\.


--
-- Data for Name: dogspecialneeds; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dogspecialneeds (dogspneed_id, dogspneed_dogid, dogspneed_conditionid, dogspneed_dignsdt, dogspneed_updatedt) FROM stdin;
1	1	3	2026-10-30 00:00:00	2026-11-15 20:02:45.54867
2	1	1	2026-10-31 00:00:00	2026-11-15 20:02:45.732587
\.


--
-- Data for Name: foodrecommendation; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.foodrecommendation (forec_id, forec_weightstid, forec_recommend, forec_updatedt) FROM stdin;
1	1	╫ש╫⌐ ╫£╫פ╫¬╫ק╫ש╫£ ╫פ╫נ╫¢╫£╫פ ╫ס╫₧╫צ╫ץ╫ƒ ╫ó╫¬╫ש╫¿ ╫⌐╫ץ╫₧╫ƒ	2026-11-15 19:48:56.648937
2	2	╫פ╫₧╫⌐╫ת/╫ש ╫ס╫פ╫נ╫¢╫£╫פ ╫¢╫ñ╫ש ╫⌐╫ó╫⌐╫ש╫¬ ╫ó╫ף ╫פ╫ש╫ץ╫¥	2026-11-15 19:48:56.819968
3	3	╫ש╫⌐ ╫£╫פ╫¬╫ק╫ש╫£ ╫פ╫נ╫¢╫£╫פ ╫ס╫₧╫צ╫ץ╫ƒ ╫₧╫ץ╫ñ╫ק╫¬ ╫⌐╫ץ╫₧╫ƒ	2026-11-15 19:48:56.990961
\.


--
-- Data for Name: objects; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.objects (obj_id, obj_name_heb, obj_name_eng, obj_desc, obj_updatedt) FROM stdin;
1	╫¬╫ñ╫¿╫ש╫ר	Menu	╫¬╫ñ╫¿╫ש╫ר	2026-11-15 19:28:53.177417
2	╫₧╫í╫ת	Screen	╫₧╫í╫ת	2026-11-15 19:28:53.35336
3	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	Text Box	╫º╫£╫ר ╫º╫ª╫¿ ╫ץ╫₧╫₧╫ץ╫º╫ף	2026-11-15 19:28:53.521148
4	╫¿╫⌐╫ש╫₧╫פ	Drop Down List	╫¿╫⌐╫ש╫₧╫פ ╫á╫ñ╫¬╫ק╫¬	2026-11-15 19:28:53.690322
5	╫¢╫ñ╫¬╫ץ╫¿ ╫ס╫ק╫ש╫¿╫פ ╫ש╫ק╫ש╫ף╫פ	Radio Button	╫ס╫ק╫ש╫¿╫פ ╫ש╫ק╫ש╫ף╫פ ╫⌐╫£ ╫נ╫ñ╫⌐╫¿╫ץ╫¬	2026-11-15 19:28:53.857464
6	╫¬╫ש╫ס╫ץ╫¬ ╫ס╫ק╫ש╫¿╫פ ╫₧╫¿╫ץ╫ס╫פ	Checkbox Group	╫ס╫ק╫ש╫¿╫פ ╫₧╫¿╫ץ╫ס╫פ ╫⌐╫£ ╫נ╫ñ╫⌐╫¿╫ץ╫ש╫ץ╫¬	2026-11-15 19:28:54.029391
7	╫ñ╫º╫ף	UI Control	╫¢╫ñ╫¬╫ץ╫¿ ╫£╫£╫ק╫ש╫ª╫פ ╫פ╫₧╫ס╫ª╫ó ╫ñ╫ó╫ץ╫£╫פ	2026-11-15 19:28:54.201511
8	╫¬╫ñ╫¿╫ש╫ר ╫פ╫₧╫ס╫ץ╫¿╫ע╫¿	Hamburger Menu	╫¬╫ñ╫¿╫ש╫ר ╫ª╫ף ╫£╫ס╫ק╫ש╫¿╫¬ ╫ñ╫ó╫ץ╫£╫ץ╫¬ ╫á╫ץ╫í╫ñ╫ץ╫¬	2026-11-15 19:28:54.376764
9	╫¬╫נ╫¿╫ש╫ת	Date	╫פ╫¢╫á╫í╫¬ ╫¬╫נ╫¿╫ש╫ת ╫₧╫£╫ץ╫ק ╫⌐╫á╫פ	2026-11-15 19:28:54.553109
\.


--
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.permissions (per_id, per_name, per_obj, per_objtype, per_mandatory, per_updatedt) FROM stdin;
1	╫₧╫í╫ת ╫¿╫נ╫⌐╫ש	╫₧╫í╫ת	2	\N	2026-11-15 19:48:58.905938
2	╫¬╫ñ╫¿╫ש╫ר ╫¿╫נ╫⌐╫ש	╫¬╫ñ╫¿╫ש╫ר	1	\N	2026-11-15 19:48:59.0759
3	╫פ╫¢╫á╫í ╫¢╫נ╫ץ╫¿╫ק	╫₧╫í╫ת	2	\N	2026-11-15 19:48:59.248
4	╫פ╫¿╫⌐╫¥	╫₧╫í╫ת	2	\N	2026-11-15 19:48:59.411183
5	╫פ╫¢╫á╫í ╫£╫ק╫⌐╫ס╫ץ╫ƒ	╫₧╫í╫ת	2	\N	2026-11-15 19:48:59.585007
6	╫נ╫ץ╫ף╫ץ╫¬	╫₧╫í╫ת	2	\N	2026-11-15 19:49:00.143027
7	╫¬╫₧╫ש╫¢╫פ	╫₧╫í╫ת	2	\N	2026-11-15 19:49:00.314086
8	╫⌐╫¥ ╫ñ╫¿╫ר╫ש	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	3	1	2026-11-15 19:49:00.545034
9	╫⌐╫¥ ╫₧╫⌐╫ñ╫ק╫פ	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	3	1	2026-11-15 19:49:00.718903
10	╫₧╫í╫ñ╫¿ ╫ר╫£╫ñ╫ץ╫ƒ	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	3	1	2026-11-15 19:49:00.891017
11	╫ף╫ץ╫נ╫£	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	3	1	2026-11-15 19:49:01.072085
12	╫⌐╫¥ ╫¢╫£╫ס	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	3	1	2026-11-15 19:49:01.237027
13	╫í╫ץ╫ע ╫¢╫£╫ס	╫¿╫⌐╫ש╫₧╫פ	4	1	2026-11-15 19:49:01.405174
14	╫¬╫¬ ╫í╫ץ╫ע ╫פ╫¢╫£╫ס	╫¿╫⌐╫ש╫₧╫פ	4	1	2026-11-15 19:49:01.579065
15	╫ע╫ש╫£ ╫פ╫¢╫£╫ס	╫¬╫נ╫¿╫ש╫ת	9	1	2026-11-15 19:49:01.747932
16	╫₧╫⌐╫º╫£ ╫פ╫¢╫£╫ס	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	3	1	2026-11-15 19:49:01.915973
17	╫¢╫£╫ס ╫¿╫נ╫⌐╫ץ╫ƒ	╫¢╫ñ╫¬╫ץ╫¿ ╫ס╫ק╫ש╫¿╫פ ╫ש╫ק╫ש╫ף╫פ	5	1	2026-11-15 19:49:02.088195
18	╫פ╫נ╫¥ ╫¿╫ע╫ש╫⌐╫ץ╫ש╫ץ╫¬ ╫ץ╫ª╫¿╫¢╫ש╫¥ ╫₧╫ש╫ץ╫ק╫ף╫ש╫¥	╫¢╫ñ╫¬╫ץ╫¿ ╫ס╫ק╫ש╫¿╫פ ╫ש╫ק╫ש╫ף╫פ	5	1	2026-11-15 19:49:02.255697
19	╫¿╫ע╫ש╫⌐╫ץ╫ש╫ץ╫¬ ╫ץ╫ª╫¿╫¢╫ש╫¥ ╫₧╫ש╫ץ╫ק╫ף╫ש╫¥	╫¬╫ש╫ס╫ץ╫¬ ╫ס╫ק╫ש╫¿╫פ ╫₧╫¿╫ץ╫ס╫פ	6	0	2026-11-15 19:49:02.425578
20	╫º╫ס╫£╫¬ ╫פ╫ץ╫ף╫ó╫ץ╫¬	╫¢╫ñ╫¬╫ץ╫¿ ╫ס╫ק╫ש╫¿╫פ ╫ש╫ק╫ש╫ף╫פ	5	1	2026-11-15 19:49:02.594991
21	╫ó╫ף╫¢╫ץ╫ƒ ╫ñ╫¿╫ץ╫ñ╫ש╫£	╫₧╫í╫ת	2	0	2026-11-15 19:49:02.764966
22	╫ó╫ף╫¢╫ץ╫ƒ ╫⌐╫¥ ╫¬╫¿╫ץ╫ñ╫פ	╫¬╫ש╫ס╫¬ ╫ר╫º╫í╫ר	3	0	2026-11-15 19:49:02.936856
23	╫ó╫ף╫¢╫ץ╫ƒ ╫₧╫ש╫á╫ץ╫ƒ ╫¬╫¿╫ץ╫ñ╫פ	╫¿╫⌐╫ש╫₧╫פ	4	0	2026-11-15 19:49:03.106629
\.


--
-- Data for Name: person; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.person (prs_id, prs_name, prs_description, prs_updatedt) FROM stdin;
1	╫ע╫ץ╫¿	╫ס╫ó╫£╫ש╫¥ ╫£╫ע╫ץ╫¿ ╫ק╫ף╫⌐	2026-11-15 19:28:52.481397
2	╫ó╫í╫ץ╫º	╫ס╫ó╫£╫ש╫¥ ╫ó╫í╫ץ╫º ╫£╫¢╫£╫ס	2026-11-15 19:28:52.667643
3	╫₧╫á╫ץ╫í╫פ	╫ס╫ó╫£╫ש╫¥ ╫₧╫á╫ץ╫í╫פ ╫£╫¢╫£╫ס	2026-11-15 19:28:52.841664
4	╫₧╫ש╫ץ╫ק╫ף	╫ס╫ó╫£╫ש╫¥ ╫⌐╫£ ╫¢╫£╫ס ╫ó╫¥ ╫ª╫ץ╫¿╫ת ╫₧╫ש╫ץ╫ק╫ף	2026-11-15 19:28:53.009245
\.


--
-- Data for Name: profile; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.profile (prf_id, prf_name, prf_desc, prf_updatedt) FROM stdin;
1	╫ק╫ף╫⌐	╫₧╫⌐╫¬╫₧╫⌐ ╫ק╫ף╫⌐	2026-11-15 19:28:52.12643
2	╫¿╫⌐╫ץ╫¥	╫₧╫⌐╫¬╫₧╫⌐ ╫¿╫⌐╫ץ╫¥	2026-11-15 19:28:52.298502
\.


--
-- Data for Name: profilepermissions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.profilepermissions (prp_id, prp_profile, prp_permission, prp_type, prp_active, prp_updatedt) FROM stdin;
1	1	1	1	1	2026-11-15 19:49:03.276929
2	1	2	1	1	2026-11-15 19:49:03.446621
3	1	3	1	1	2026-11-15 19:49:03.616926
4	1	4	1	1	2026-11-15 19:49:03.787945
5	1	5	1	1	2026-11-15 19:49:03.957103
6	1	6	1	1	2026-11-15 19:49:04.127963
7	1	7	1	1	2026-11-15 19:49:04.304937
8	1	8	1	1	2026-11-15 19:49:04.476074
9	1	9	1	1	2026-11-15 19:49:04.649952
10	1	10	1	1	2026-11-15 19:49:04.819017
11	1	11	1	1	2026-11-15 19:49:04.990976
12	1	12	1	1	2026-11-15 19:49:05.164172
13	1	13	1	1	2026-11-15 19:49:05.332136
14	1	14	1	1	2026-11-15 19:49:05.5026
15	1	15	1	1	2026-11-15 19:49:05.672615
16	1	16	1	1	2026-11-15 19:49:05.838172
17	1	17	1	1	2026-11-15 19:49:06.009915
18	1	18	1	1	2026-11-15 19:49:06.186028
19	1	19	1	1	2026-11-15 19:49:06.351001
20	1	20	1	1	2026-11-15 19:49:06.521362
21	1	21	0	1	2026-11-15 19:49:06.691015
22	1	22	0	1	2026-11-15 19:49:06.862059
23	1	23	0	1	2026-11-15 19:49:07.027138
24	2	1	1	1	2026-11-15 19:49:07.195957
25	2	2	1	1	2026-11-15 19:49:07.362967
26	2	3	1	1	2026-11-15 19:49:07.531204
27	2	4	1	1	2026-11-15 19:49:07.705012
28	2	5	1	1	2026-11-15 19:49:07.873137
29	2	6	1	1	2026-11-15 19:49:08.044059
30	2	7	1	1	2026-11-15 19:49:08.212043
31	2	8	1	1	2026-11-15 19:49:08.387095
32	2	9	1	1	2026-11-15 19:49:08.566945
33	2	10	1	1	2026-11-15 19:49:08.733971
34	2	11	1	1	2026-11-15 19:49:08.901975
35	2	12	1	1	2026-11-15 19:49:09.073947
36	2	13	1	1	2026-11-15 19:49:09.244126
37	2	14	1	1	2026-11-15 19:49:09.412917
38	2	15	1	1	2026-11-15 19:49:09.585086
39	2	16	1	1	2026-11-15 19:49:09.75504
40	2	17	1	1	2026-11-15 19:49:09.926121
41	2	18	1	1	2026-11-15 19:49:10.099944
42	2	19	1	1	2026-11-15 19:49:10.264142
43	2	20	1	1	2026-11-15 19:49:10.433183
44	2	21	1	1	2026-11-15 19:49:10.602021
45	2	22	1	1	2026-11-15 19:49:10.777936
46	2	23	1	1	2026-11-15 19:49:10.946989
\.


--
-- Data for Name: specialconditions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.specialconditions (spcon_id, spcon_name, spcon_category, spcon_updatedt) FROM stdin;
1	╫נ╫£╫¿╫ע╫ש╫פ ╫£╫ó╫ץ╫ú	╫¬╫צ╫ץ╫á╫¬╫ש	2026-11-15 19:48:57.161997
2	╫¿╫ע╫ש╫⌐╫ץ╫¬ ╫£╫ף╫ע╫á╫ש╫¥ Grain Intolerance	╫¬╫צ╫ץ╫á╫¬╫ש	2026-11-15 19:48:57.330902
3	╫⌐╫ס╫¿ ╫ס╫נ╫ע╫ƒ ╫נ╫ץ ╫⌐╫ש╫º╫ץ╫¥ ╫נ╫ץ╫¿╫ר╫ץ╫ñ╫ף╫ש	╫¿╫ñ╫ץ╫נ╫ש	2026-11-15 19:48:57.503911
4	╫ף╫£╫º╫¬ ╫ñ╫¿╫º╫ש╫¥ Arthritis Hip Dysplasia	╫¿╫ñ╫ץ╫נ╫ש	2026-11-15 19:48:57.672992
5	╫í╫ץ╫¢╫¿╫¬ ╫¢╫£╫ס╫ש╫¥ Canine Diabetes	╫¿╫ñ╫ץ╫נ╫ש	2026-11-15 19:48:57.840904
\.


--
-- Data for Name: userperson; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.userperson (usper_id, usper_user, usper_person, usper_updatedt) FROM stdin;
1	1	3	2026-11-01 00:00:00
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (user_id, user_name, user_phone, user_email, user_msg, user_profile, user_person, user_updatedt, id, user_password_hash, user_password_salt) FROM stdin;
1	╫₧╫ש╫¢╫£ ╫ש╫⌐╫¿╫נ╫£╫ש	0502225555	Michal@gmai.com	1	2	3	2026-11-15 20:02:44.966449	1	d2eee7ee4be4344f6a3a8824b3f5a88b11cbd49ac09ad389af4ca36b08d9887fee05a4776e18c98eb99cd6be6f5c9e27e27c361832f91a413307664cc01a2be8	9394f9b59dac16ea0600980a4bdfe9f2
\.


--
-- Data for Name: weight; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.weight (wgt_id, wgt_status, wgt_updatedt, wgt_updateuser) FROM stdin;
1	╫¬╫¬ ╫₧╫⌐╫º╫£	2026-11-15 19:48:56.12963	system
2	╫₧╫⌐╫º╫£ ╫¬╫º╫ש╫ƒ	2026-11-15 19:48:56.301635	system
3	╫₧╫⌐╫º╫£ ╫ó╫ץ╫ף╫ú	2026-11-15 19:48:56.485953	system
\.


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
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_id_seq', 1, true);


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
-- Name: users users_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_id_key UNIQUE (id);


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
--     ADD CONSTRAINT app_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: conditionrecommendations conditionrecommendations_corec_conditionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditionrecommendations
    ADD CONSTRAINT conditionrecommendations_corec_conditionid_fkey FOREIGN KEY (corec_conditionid) REFERENCES public.specialconditions(spcon_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogmedications dogmedications_dogmed_conditionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogmedications
    ADD CONSTRAINT dogmedications_dogmed_conditionid_fkey FOREIGN KEY (dogmed_conditionid) REFERENCES public.conditionrecommendations(corec_id) ON UPDATE CASCADE ON DELETE RESTRICT;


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
-- Name: dogrecommendation dogrecommendation_dogrec_specilcoid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogrecommendation
    ADD CONSTRAINT dogrecommendation_dogrec_specilcoid_fkey FOREIGN KEY (dogrec_specilcoid) REFERENCES public.conditionrecommendations(corec_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: dogs dogs_dog_owner_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dogs
    ADD CONSTRAINT dogs_dog_owner_fkey FOREIGN KEY (dog_owner) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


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
-- PostgreSQL database dump complete
--

\unrestrict BxciwBcnemXFGgKtRC2qfcj9xyKWqMuWWVrQkfmIcGjHMDw8fc0WcApRi6QNFIC

