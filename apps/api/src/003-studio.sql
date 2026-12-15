CREATE TABLE notebooks (
  owner_id uuid NOT NULL,
  project_id uuid NOT NULL,
  note text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  PRIMARY KEY(owner_id,project_id),
  FOREIGN KEY(owner_id,project_id) REFERENCES projects(owner_id,id)
);
CREATE TABLE runs (
  owner_id uuid NOT NULL,
  project_id uuid NOT NULL,
  id uuid NOT NULL,
  payload jsonb NOT NULL,
  created timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,id),
  FOREIGN KEY(owner_id,project_id) REFERENCES projects(owner_id,id)
);
CREATE INDEX queue_order ON runs(owner_id,created) WHERE payload->>'phase'='queued';
ALTER TABLE notebooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY notebook_owner ON notebooks USING (owner_id=nullif(current_setting('arturo.owner',true),'')::uuid);
CREATE POLICY run_owner ON runs USING (owner_id=nullif(current_setting('arturo.owner',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE ON notebooks,runs TO arturo_member;
