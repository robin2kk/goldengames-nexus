CREATE TABLE IF NOT EXISTS transfers (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, size INTEGER NOT NULL,
 object_key TEXT UNIQUE NOT NULL, upload TEXT, parts TEXT NOT NULL DEFAULT '[]',
 state TEXT NOT NULL, expires INTEGER NOT NULL, busy INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS one_transfer ON transfers((1)) WHERE state IN ('opening','active','finishing');
CREATE TABLE IF NOT EXISTS file_notes (object_key TEXT PRIMARY KEY, description TEXT NOT NULL);
