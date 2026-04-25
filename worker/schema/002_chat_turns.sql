CREATE TABLE IF NOT EXISTS chat_turns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_group_id TEXT NOT NULL,
  platform_user_id TEXT NOT NULL,
  platform_message_id TEXT NOT NULL UNIQUE,
  user_name TEXT NOT NULL,
  user_prompt TEXT NOT NULL,
  assistant_reply TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chat_turns_group_user_created
  ON chat_turns(platform_group_id, platform_user_id, created_at DESC);
