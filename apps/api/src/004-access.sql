ALTER TABLE accounts
  ADD COLUMN email text UNIQUE CHECK (email = lower(btrim(email))),
  ADD COLUMN is_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN confirmed_at timestamptz,
  ADD COLUMN failures smallint NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 5),
  ADD COLUMN locked_until timestamptz,
  ADD CHECK (NOT is_admin OR email IS NOT NULL);
CREATE UNIQUE INDEX single_initial_admin ON accounts(is_admin) WHERE is_admin;

ALTER TABLE sessions
  ADD COLUMN started_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN last_used timestamptz NOT NULL DEFAULT now();
CREATE INDEX sessions_by_owner ON sessions(owner_id, started_at);

-- Desafios separados por navegador. Os limites por titular sobrevivem a reinícios.
CREATE TABLE activations (
  owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  browser_hash text PRIMARY KEY,
  code_hash text NOT NULL,
  salt text NOT NULL,
  digest text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE security_events (
  owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  event text NOT NULL CHECK (event IN
    ('provisioned','code_requested','code_failed','code_invalid','activated',
     'login','login_failed','blocked','changed','logout','expired'))
);
CREATE INDEX events_by_owner ON security_events(owner_id, event, occurred_at);
