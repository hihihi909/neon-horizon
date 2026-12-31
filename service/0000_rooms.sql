CREATE TABLE IF NOT EXISTS race_rooms (
 id TEXT PRIMARY KEY,
 data TEXT NOT NULL,
 revision INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS race_rooms_fresh ON race_rooms(updated_at);
