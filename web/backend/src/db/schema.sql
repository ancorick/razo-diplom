-- CV Match schema. Idempotent: applied on every server start.
-- Records with a status are soft-deleted (status = 'deleted') so the admin still sees them.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT        NOT NULL,
  email         TEXT        NOT NULL,
  role          TEXT        NOT NULL DEFAULT 'candidate' CHECK (role IN ('candidate', 'hr', 'admin')),
  status        TEXT        NOT NULL DEFAULT 'pending'   CHECK (status IN ('pending', 'approved', 'banned', 'deleted')),
  password_hash TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));

CREATE TABLE IF NOT EXISTS vacancies (
  id                        SERIAL PRIMARY KEY,
  title                     TEXT        NOT NULL,
  category                  TEXT        NOT NULL DEFAULT 'Другое',
  level                     TEXT        NOT NULL DEFAULT 'Middle' CHECK (level IN ('Junior', 'Middle', 'Senior')),
  team                      TEXT        NOT NULL DEFAULT '',
  location                  TEXT        NOT NULL DEFAULT '',
  format                    TEXT        NOT NULL DEFAULT 'Офис' CHECK (format IN ('Офис', 'Гибрид', 'Удалённо')),
  summary                   TEXT        NOT NULL DEFAULT '',
  required_skills           JSONB       NOT NULL DEFAULT '[]',
  nice_skills               JSONB       NOT NULL DEFAULT '[]',
  min_years                 INTEGER     NOT NULL DEFAULT 0 CHECK (min_years >= 0),
  requires_higher_education BOOLEAN     NOT NULL DEFAULT false,
  status                    TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'archived', 'deleted')),
  created_by                INTEGER     REFERENCES users (id) ON DELETE SET NULL,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS applications (
  id               SERIAL PRIMARY KEY,
  user_id          INTEGER     REFERENCES users (id) ON DELETE SET NULL,
  vacancy_id       INTEGER     NOT NULL REFERENCES vacancies (id) ON DELETE CASCADE,
  name             TEXT        NOT NULL,
  email            TEXT        NOT NULL,
  resume_file_name TEXT,
  resume_text      TEXT        NOT NULL DEFAULT '',
  cover_letter     TEXT        NOT NULL DEFAULT '',
  analysis         JSONB       NOT NULL,
  score            INTEGER     GENERATED ALWAYS AS ((analysis ->> 'score')::int) STORED,
  status           TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'approved', 'rejected', 'deleted')),
  notes            TEXT        NOT NULL DEFAULT '',
  demo             BOOLEAN     NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- one live application per person and vacancy
CREATE UNIQUE INDEX IF NOT EXISTS applications_once_key ON applications (vacancy_id, lower(email)) WHERE status <> 'deleted';

-- every analysis run: the raw material of the admin statistics
CREATE TABLE IF NOT EXISTS checks (
  id          SERIAL PRIMARY KEY,
  source      TEXT        NOT NULL CHECK (source IN ('catalog', 'url', 'text')),
  vacancy_id  INTEGER     REFERENCES vacancies (id) ON DELETE SET NULL,
  title       TEXT        NOT NULL,
  category    TEXT        NOT NULL DEFAULT 'Другое',
  score       INTEGER     NOT NULL CHECK (score BETWEEN 0 AND 100),
  submitted   BOOLEAN     NOT NULL DEFAULT false,
  url         TEXT,
  draft       JSONB,
  demo        BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- candidates who agreed to be found by recruiters
CREATE TABLE IF NOT EXISTS pool (
  id               SERIAL PRIMARY KEY,
  name             TEXT        NOT NULL,
  email            TEXT        NOT NULL,
  resume_file_name TEXT,
  resume_text      TEXT        NOT NULL DEFAULT '',
  last_title       TEXT        NOT NULL DEFAULT '',
  last_score       INTEGER     NOT NULL DEFAULT 0,
  demo             BOOLEAN     NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS pool_email_key ON pool (lower(email));

-- HR batch comparisons of several resumes against one vacancy
CREATE TABLE IF NOT EXISTS screenings (
  id          SERIAL PRIMARY KEY,
  created_by  INTEGER     REFERENCES users (id) ON DELETE SET NULL,
  source      TEXT        NOT NULL CHECK (source IN ('catalog', 'url', 'text')),
  url         TEXT,
  vacancy     JSONB       NOT NULL,
  results     JSONB       NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_status_idx        ON users (status);
CREATE INDEX IF NOT EXISTS vacancies_status_idx    ON vacancies (status);
CREATE INDEX IF NOT EXISTS applications_status_idx ON applications (status);
CREATE INDEX IF NOT EXISTS applications_vacancy_idx ON applications (vacancy_id);
CREATE INDEX IF NOT EXISTS checks_created_idx      ON checks (created_at);
