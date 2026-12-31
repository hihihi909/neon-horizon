CREATE TABLE IF NOT EXISTS finishes (
 race TEXT NOT NULL,
 driver TEXT NOT NULL,
 name TEXT NOT NULL,
 week INTEGER NOT NULL,
 event TEXT NOT NULL,
 points INTEGER NOT NULL,
 elapsed INTEGER NOT NULL,
 recorded INTEGER NOT NULL,
 PRIMARY KEY (race, driver)
);
CREATE INDEX IF NOT EXISTS finishes_event ON finishes(event, week, driver);
CREATE INDEX IF NOT EXISTS finishes_driver ON finishes(driver, recorded);
CREATE TABLE IF NOT EXISTS invitations (
 code TEXT PRIMARY KEY,
 room TEXT NOT NULL,
 created INTEGER NOT NULL
);
