CREATE TABLE IF NOT EXISTS monitored_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_group_id TEXT NOT NULL UNIQUE,
  group_name TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS raw_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,
  platform_message_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  content_text TEXT NOT NULL,
  raw_json TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (group_id) REFERENCES monitored_groups(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_raw_messages_group_message
  ON raw_messages(group_id, platform_message_id);

CREATE INDEX IF NOT EXISTS idx_raw_messages_sent_at
  ON raw_messages(sent_at);

CREATE TABLE IF NOT EXISTS summary_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_type TEXT NOT NULL,
  window_start TEXT NOT NULL,
  window_end TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  summary_text TEXT,
  deepening_text TEXT,
  chat_digest_text TEXT,
  term_explanations_json TEXT,
  report_html TEXT,
  pdf_status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_summary_jobs_unique_window
  ON summary_jobs(job_type, window_start, window_end);

CREATE TABLE IF NOT EXISTS delivery_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  summary_job_id INTEGER NOT NULL,
  recipient_qq TEXT NOT NULL,
  text_payload TEXT NOT NULL,
  pdf_storage_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  last_attempted_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (summary_job_id) REFERENCES summary_jobs(id)
);

CREATE INDEX IF NOT EXISTS idx_delivery_tasks_status
  ON delivery_tasks(status, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_tasks_summary_recipient
  ON delivery_tasks(summary_job_id, recipient_qq);

CREATE TABLE IF NOT EXISTS system_config (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
