-- Run once as the migration owner after schema.sql. Create minidrive_app
-- as a login only. The Express server verifies individual users and owners.
BEGIN;
GRANT USAGE ON SCHEMA drive TO minidrive_app;
GRANT SELECT, INSERT (id,email,name,password_hash), UPDATE (name,password_hash) ON drive.accounts TO minidrive_app;
GRANT SELECT, INSERT, DELETE ON drive.sessions, drive.shares TO minidrive_app;
GRANT SELECT, INSERT, UPDATE (name,parent,favorite,trashed,modified), DELETE ON drive.items TO minidrive_app;
GRANT SELECT, INSERT, UPDATE (digest), DELETE ON drive.recovery TO minidrive_app;
GRANT SELECT, INSERT ON drive.events TO minidrive_app;

ALTER TABLE drive.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE drive.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE drive.shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE drive.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE drive.recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE drive.events ENABLE ROW LEVEL SECURITY;

-- These policies only apply to the server login, within the grants above.
CREATE POLICY drive_server ON drive.accounts TO minidrive_app USING (true) WITH CHECK (true);
CREATE POLICY drive_server ON drive.sessions TO minidrive_app USING (true) WITH CHECK (true);
CREATE POLICY drive_server ON drive.shares TO minidrive_app USING (true) WITH CHECK (true);
CREATE POLICY drive_server ON drive.items TO minidrive_app USING (true) WITH CHECK (true);
CREATE POLICY drive_server ON drive.recovery TO minidrive_app USING (true) WITH CHECK (true);
CREATE POLICY drive_server ON drive.events TO minidrive_app USING (true) WITH CHECK (true);
COMMIT;
