CREATE TABLE IF NOT EXISTS profiles (
  owner TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  week TEXT NOT NULL,
  progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 100)
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
  menu TEXT NOT NULL,
  groups_json TEXT NOT NULL,
  estimated INTEGER NOT NULL CHECK(estimated IN (0, 1)),
  photo TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_recent ON posts(created_at DESC, id);
CREATE TABLE IF NOT EXISTS used_coupons (
  id TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS used_coupons_expiry ON used_coupons(expires_at);
