CREATE TABLE jobs (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, company TEXT NOT NULL, url TEXT,
  posted TEXT, found TEXT, status TEXT NOT NULL DEFAULT 'recommended', fit REAL, scored_by TEXT,
  source TEXT, location TEXT, work_type TEXT, salary TEXT, verdict TEXT, notes TEXT,
  applied_at TEXT, interview_at TEXT, description TEXT,
  matches TEXT, gaps TEXT, claims TEXT, tips TEXT, keywords TEXT, changes TEXT, extra TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX jobs_status ON jobs(status);
CREATE TABLE seen (key TEXT PRIMARY KEY);
CREATE TABLE history (id INTEGER PRIMARY KEY, at TEXT NOT NULL, text TEXT NOT NULL, job_id TEXT);
CREATE TABLE profile_rows (section TEXT NOT NULL, position INTEGER NOT NULL, row TEXT NOT NULL, PRIMARY KEY (section, position));
CREATE TABLE docs (name TEXT PRIMARY KEY, text TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE queue (position INTEGER PRIMARY KEY, run TEXT NOT NULL);
CREATE TABLE ai_usage (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, entry TEXT NOT NULL);
CREATE TABLE snapshots (name TEXT PRIMARY KEY, at TEXT NOT NULL, data TEXT NOT NULL);
