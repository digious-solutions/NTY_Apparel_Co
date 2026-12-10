CREATE TABLE IF NOT EXISTS klaviyo_application_queue (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  lift_type ENUM('Bench Press', 'Deadlift') NOT NULL,
  event_type ENUM('received', 'approved', 'rejected') NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  weight_tier INT NOT NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lease_token CHAR(36) DEFAULT NULL,
  UNIQUE KEY uniq_klaviyo_application_event (application_id, lift_type, event_type),
  INDEX idx_klaviyo_application_due (next_attempt_at),
  INDEX idx_klaviyo_application_order (application_id, lift_type, id)
);
