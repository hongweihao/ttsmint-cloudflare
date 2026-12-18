-- 自建实例只保存免费生成。保留共享存储层需要的列。
CREATE TABLE mcp_generations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_kind TEXT NOT NULL CHECK (credential_kind IN ('api_key', 'oauth')),
  credential_id TEXT NOT NULL,
  reservation_id TEXT CHECK (reservation_id IS NULL),
  status TEXT NOT NULL CHECK (status IN ('pending', 'ready', 'failed', 'expired')),
  lease_expires_at INTEGER NOT NULL,
  lease_token TEXT NOT NULL,
  subtitle_format TEXT CHECK (subtitle_format IS NULL OR subtitle_format IN ('srt', 'vtt')),
  audio_key TEXT UNIQUE,
  subtitle_key TEXT UNIQUE,
  mime TEXT NOT NULL DEFAULT 'audio/mpeg',
  size INTEGER CHECK (size IS NULL OR size >= 0),
  charged_credits INTEGER NOT NULL CHECK (charged_credits = 0),
  ready_at INTEGER,
  expires_at INTEGER NOT NULL,
  failure_code TEXT,
  files_deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX idx_mcp_generations_user_credential
  ON mcp_generations(user_id, credential_kind, credential_id, created_at DESC);
CREATE INDEX idx_mcp_generations_status_lease ON mcp_generations(status, lease_expires_at, created_at);
CREATE INDEX idx_mcp_generations_expiry ON mcp_generations(status, expires_at);

-- 保存尝试计数和租约，文稿与音频不写入这张表。
CREATE TABLE mcp_free_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  characters INTEGER NOT NULL CHECK (characters > 0),
  lease_expires_at INTEGER NOT NULL,
  released_at INTEGER
);
CREATE INDEX idx_mcp_free_attempts_day ON mcp_free_attempts(started_at);
CREATE INDEX idx_mcp_free_attempts_user_day ON mcp_free_attempts(user_id, started_at, characters);
CREATE INDEX idx_mcp_free_attempts_active ON mcp_free_attempts(lease_expires_at, user_id) WHERE released_at IS NULL;
