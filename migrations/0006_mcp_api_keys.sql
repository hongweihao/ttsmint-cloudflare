-- 用户 MCP 密钥只保存摘要；每个用户最多保留 10 个有效密钥。
CREATE TABLE mcp_api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 64),
  token_hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX idx_mcp_api_keys_user ON mcp_api_keys(user_id, revoked_at);
CREATE TRIGGER mcp_api_keys_limit BEFORE INSERT ON mcp_api_keys
WHEN (SELECT COUNT(*) FROM mcp_api_keys WHERE user_id = NEW.user_id AND revoked_at IS NULL) >= 10
BEGIN
  SELECT RAISE(ABORT, 'MCP_KEY_LIMIT');
END;
