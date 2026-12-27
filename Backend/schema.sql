-- Private schema keeps the app out of Supabase's default public API schema.
CREATE SCHEMA IF NOT EXISTS drive;
CREATE TABLE IF NOT EXISTS drive.accounts (
 id uuid PRIMARY KEY, email text UNIQUE NOT NULL, name text NOT NULL,
 password_hash text NOT NULL, quota integer NOT NULL DEFAULT 26214400 CHECK(quota>0),
 created_at timestamptz NOT NULL DEFAULT now()
);
-- Existing files remain readable even when an account is above the new limit.
ALTER TABLE drive.accounts ALTER COLUMN quota SET DEFAULT 26214400;
UPDATE drive.accounts SET quota=26214400 WHERE quota>26214400;
CREATE TABLE IF NOT EXISTS drive.sessions (
 digest text PRIMARY KEY, owner uuid NOT NULL REFERENCES drive.accounts ON DELETE CASCADE,
 expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS drive.items (
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES drive.accounts ON DELETE CASCADE,
 parent uuid, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160),
 folder boolean NOT NULL DEFAULT false, bytes integer NOT NULL DEFAULT 0 CHECK(bytes>=0),
 mime text, favorite boolean NOT NULL DEFAULT false, trashed timestamptz,
 modified timestamptz NOT NULL DEFAULT now(), created timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,owner), FOREIGN KEY(parent,owner) REFERENCES drive.items(id,owner),
 CHECK (id<>parent), CHECK (NOT folder OR (bytes=0 AND mime IS NULL))
);
CREATE INDEX IF NOT EXISTS listing ON drive.items(owner,parent,modified DESC);
CREATE TABLE IF NOT EXISTS drive.shares (
 id uuid PRIMARY KEY, item uuid NOT NULL REFERENCES drive.items ON DELETE CASCADE,
 recipient uuid REFERENCES drive.accounts ON DELETE CASCADE, digest text UNIQUE,
 expires timestamptz NOT NULL,
 CHECK ((recipient IS NULL) <> (digest IS NULL))
);
CREATE INDEX IF NOT EXISTS share_items ON drive.shares(item);
CREATE INDEX IF NOT EXISTS inbox ON drive.shares(recipient);
CREATE TABLE IF NOT EXISTS drive.events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner uuid NOT NULL REFERENCES drive.accounts ON DELETE CASCADE,
 action text NOT NULL, label text NOT NULL, request_id uuid NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS history ON drive.events(owner,id DESC);
ALTER TABLE drive.items ADD COLUMN IF NOT EXISTS checksum text;
CREATE INDEX IF NOT EXISTS matching_content ON drive.items(owner,checksum) WHERE checksum IS NOT NULL;
CREATE TABLE IF NOT EXISTS drive.recovery (
 owner uuid PRIMARY KEY REFERENCES drive.accounts ON DELETE CASCADE,
 digest text UNIQUE NOT NULL
);
