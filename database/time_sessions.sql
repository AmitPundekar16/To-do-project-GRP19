USE tododb;

CREATE TABLE IF NOT EXISTS time_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT NOT NULL,
    user_id INT NOT NULL,
    session_type ENUM('focus', 'break') NOT NULL,
    started_at DATETIME NOT NULL,
    ended_at DATETIME NOT NULL,
    duration_seconds INT NOT NULL,
    CONSTRAINT fk_time_sessions_task
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_time_sessions_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_duration_positive CHECK (duration_seconds > 0),
    CONSTRAINT chk_end_after_start CHECK (ended_at >= started_at),
    INDEX idx_time_sessions_task (task_id),
    INDEX idx_time_sessions_user_started (user_id, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;