-- OAuth 授权状态；授权码和令牌仅保存摘要，不保存明文。
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS oauth_clients (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 64),
  redirect_uri TEXT NOT NULL CHECK (length(redirect_uri) BETWEEN 1 AND 2048),
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_oauth_clients_owner ON oauth_clients(owner_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_oauth_clients_active ON oauth_clients(owner_user_id, revoked_at);

-- 数据库触发器保证并发登记时每个用户最多五个有效客户端。
CREATE TRIGGER IF NOT EXISTS oauth_clients_limit
BEFORE INSERT ON oauth_clients
WHEN NEW.revoked_at IS NULL
 AND (SELECT COUNT(*) FROM oauth_clients WHERE owner_user_id = NEW.owner_user_id AND revoked_at IS NULL) >= 5
BEGIN
  SELECT RAISE(ABORT, 'OAUTH_CLIENT_LIMIT');
END;

CREATE TRIGGER IF NOT EXISTS oauth_clients_reactivation_limit
BEFORE UPDATE OF revoked_at ON oauth_clients
WHEN OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL
 AND (SELECT COUNT(*) FROM oauth_clients WHERE owner_user_id = NEW.owner_user_id AND revoked_at IS NULL) >= 5
BEGIN
  SELECT RAISE(ABORT, 'OAUTH_CLIENT_LIMIT');
END;

CREATE TABLE IF NOT EXISTS oauth_requests (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  browser_hash TEXT NOT NULL CHECK (length(browser_hash) = 64),
  state TEXT NOT NULL CHECK (length(state) BETWEEN 1 AND 2048),
  redirect_uri TEXT NOT NULL CHECK (length(redirect_uri) BETWEEN 1 AND 2048),
  resource TEXT NOT NULL CHECK (length(resource) BETWEEN 1 AND 2048),
  scopes TEXT NOT NULL CHECK (length(scopes) BETWEEN 1 AND 512),
  code_challenge TEXT NOT NULL CHECK (length(code_challenge) = 43),
  code_challenge_method TEXT NOT NULL DEFAULT 'S256' CHECK (code_challenge_method = 'S256'),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  consumed_at INTEGER,
  -- 随机消费标识区分同一秒内竞争事务的唯一胜者。
  consumed_marker TEXT
);
CREATE INDEX IF NOT EXISTS idx_oauth_requests_expiry ON oauth_requests(expires_at, consumed_at);
CREATE INDEX IF NOT EXISTS idx_oauth_requests_browser ON oauth_requests(browser_hash, expires_at);

CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash TEXT PRIMARY KEY CHECK (length(code_hash) = 64),
  request_id TEXT NOT NULL UNIQUE REFERENCES oauth_requests(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL CHECK (length(redirect_uri) BETWEEN 1 AND 2048),
  resource TEXT NOT NULL CHECK (length(resource) BETWEEN 1 AND 2048),
  scopes TEXT NOT NULL CHECK (length(scopes) BETWEEN 1 AND 512),
  code_challenge TEXT NOT NULL CHECK (length(code_challenge) = 43),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  consumed_marker TEXT
);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_expiry ON oauth_codes(expires_at, consumed_at);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_client ON oauth_codes(client_id, user_id);

CREATE TABLE IF NOT EXISTS oauth_grants (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource TEXT NOT NULL CHECK (length(resource) BETWEEN 1 AND 2048),
  scopes TEXT NOT NULL CHECK (length(scopes) BETWEEN 1 AND 512),
  created_at INTEGER NOT NULL,
  absolute_expires_at INTEGER NOT NULL CHECK (absolute_expires_at > created_at),
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_oauth_grants_user ON oauth_grants(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_oauth_grants_client ON oauth_grants(client_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_oauth_grants_expiry ON oauth_grants(absolute_expires_at, revoked_at);

CREATE TRIGGER IF NOT EXISTS oauth_grants_owner_guard
BEFORE INSERT ON oauth_grants
WHEN (SELECT owner_user_id FROM oauth_clients WHERE id = NEW.client_id) IS NULL
  OR (SELECT owner_user_id FROM oauth_clients WHERE id = NEW.client_id) <> NEW.user_id
BEGIN
  SELECT RAISE(ABORT, 'OAUTH_CLIENT_OWNER_MISMATCH');
END;

CREATE TABLE IF NOT EXISTS oauth_tokens (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  kind TEXT NOT NULL CHECK (kind IN ('access', 'refresh')),
  grant_id TEXT NOT NULL REFERENCES oauth_grants(id) ON DELETE CASCADE,
  parent_hash TEXT REFERENCES oauth_tokens(token_hash),
  -- 每个令牌保存收窄后的权限，授权族保留最初批准的权限上限。
  scopes TEXT NOT NULL CHECK (length(scopes) BETWEEN 1 AND 512),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  consumed_marker TEXT
);
CREATE INDEX IF NOT EXISTS idx_oauth_tokens_grant ON oauth_tokens(grant_id, kind, consumed_at);
CREATE INDEX IF NOT EXISTS idx_oauth_tokens_expiry ON oauth_tokens(expires_at, consumed_at);
