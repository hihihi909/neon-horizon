CREATE TABLE IF NOT EXISTS racing_teams (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 owner TEXT NOT NULL,
 invite TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS team_drivers (
 driver TEXT PRIMARY KEY,
 team TEXT NOT NULL,
 name TEXT NOT NULL,
 joined INTEGER NOT NULL,
 car TEXT
);
CREATE INDEX IF NOT EXISTS team_roster ON team_drivers(team, joined);
