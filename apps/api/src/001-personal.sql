CREATE ROLE arturo_member NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE TABLE accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 username text UNIQUE NOT NULL, salt text NOT NULL, digest text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
 digest text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires_at);
CREATE TABLE projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES accounts(id), name text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner_id,id)
);
CREATE UNIQUE INDEX project_names ON projects(owner_id,lower(name));
CREATE TABLE tasks (
 owner_id uuid NOT NULL, id uuid NOT NULL, project_id uuid NOT NULL,
 payload jsonb NOT NULL, progress integer NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
 started_at timestamptz DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,id),
 FOREIGN KEY(owner_id,project_id) REFERENCES projects(owner_id,id)
);
CREATE INDEX recent_tasks ON tasks(owner_id,updated_at DESC);
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY project_isolation ON projects
 USING (owner_id = nullif(current_setting('arturo.owner',true),'')::uuid)
 WITH CHECK (owner_id = nullif(current_setting('arturo.owner',true),'')::uuid);
CREATE POLICY task_isolation ON tasks
 USING (owner_id = nullif(current_setting('arturo.owner',true),'')::uuid)
 WITH CHECK (owner_id = nullif(current_setting('arturo.owner',true),'')::uuid);
GRANT SELECT,INSERT ON projects TO arturo_member;
GRANT SELECT,INSERT,UPDATE ON tasks TO arturo_member;
