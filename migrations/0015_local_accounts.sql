-- 自建实例的本地身份，复用用户、会话和 MCP 授权主键。
CREATE TABLE local_passwords (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
  CHECK (username = lower(username) AND length(username) BETWEEN 3 AND 32)
);
CREATE UNIQUE INDEX local_passwords_one_admin ON local_passwords(role) WHERE role = 'admin';

CREATE TABLE local_account_tokens (
  token_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('invite', 'reset')),
  target_user_id TEXT REFERENCES local_passwords(user_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  consumed_by TEXT,
  CHECK ((purpose = 'reset') = (target_user_id IS NOT NULL))
);
CREATE INDEX local_account_tokens_expiry ON local_account_tokens(expires_at);
CREATE INDEX local_account_tokens_target ON local_account_tokens(target_user_id);

CREATE TABLE local_auth_attempts (
  id INTEGER PRIMARY KEY,
  network_hash TEXT NOT NULL,
  username TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);
CREATE INDEX local_auth_attempts_network ON local_auth_attempts(network_hash, attempted_at);
CREATE INDEX local_auth_attempts_expiry ON local_auth_attempts(attempted_at);

CREATE TRIGGER local_password_changed AFTER UPDATE OF password_hash ON local_passwords
WHEN NEW.password_hash <> OLD.password_hash
BEGIN
  UPDATE sessions SET revoked_at = unixepoch() WHERE user_id = NEW.user_id AND revoked_at IS NULL;
  DELETE FROM local_account_tokens WHERE target_user_id = NEW.user_id AND consumed_by IS NULL;
END;
