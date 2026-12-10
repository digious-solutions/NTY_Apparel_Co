CREATE TABLE IF NOT EXISTS klaviyo_signup_queue (
  user_id INT NOT NULL PRIMARY KEY,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lease_token CHAR(36) DEFAULT NULL,
  INDEX idx_klaviyo_signup_due (next_attempt_at),
  CONSTRAINT fk_klaviyo_signup_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
