CREATE TABLE linked_accounts (
  owner_id uuid NOT NULL REFERENCES accounts(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  label text NOT NULL,
  PRIMARY KEY(owner_id,id)
);
CREATE UNIQUE INDEX distinct_labels ON linked_accounts(owner_id,provider,lower(label));
CREATE TABLE maestro (
  owner_id uuid PRIMARY KEY REFERENCES accounts(id),
  config jsonb NOT NULL
);
ALTER TABLE linked_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE maestro ENABLE ROW LEVEL SECURITY;
CREATE POLICY links_owner ON linked_accounts USING (owner_id = nullif(current_setting('arturo.owner',true),'')::uuid);
CREATE POLICY maestro_owner ON maestro USING (owner_id = nullif(current_setting('arturo.owner',true),'')::uuid);
GRANT SELECT,INSERT,DELETE ON linked_accounts TO arturo_member;
GRANT SELECT,INSERT,UPDATE,DELETE ON maestro TO arturo_member;
