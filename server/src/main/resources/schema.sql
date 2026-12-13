CREATE TABLE IF NOT EXISTS zh_user (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    login_key VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- The head carries the optimistic lock and a single pre-import recovery point.
CREATE TABLE IF NOT EXISTS zh_journal (
    user_id BIGINT NOT NULL PRIMARY KEY,
    rev BIGINT NOT NULL DEFAULT 0,
    goal TEXT NOT NULL,
    last_skill_id VARCHAR(160),
    previous_data LONGTEXT,
    FOREIGN KEY (user_id) REFERENCES zh_user(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS zh_category (
    user_id BIGINT NOT NULL,
    category_name VARCHAR(256) NOT NULL,
    PRIMARY KEY (user_id, category_name),
    FOREIGN KEY (user_id) REFERENCES zh_journal(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Every foreign key includes the owner, preserving isolation even when two
-- users import the same backup and therefore use the same local identifiers.
CREATE TABLE IF NOT EXISTS zh_skill (
    user_id BIGINT NOT NULL,
    id VARCHAR(160) NOT NULL,
    position_no INT NOT NULL,
    skill_name VARCHAR(256) NOT NULL,
    category_name VARCHAR(256) NOT NULL,
    mastered_at BIGINT,
    featured_id VARCHAR(160),
    next_practice TEXT NOT NULL,
    archived_at BIGINT,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, category_name) REFERENCES zh_category(user_id, category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS zh_entry (
    user_id BIGINT NOT NULL,
    id VARCHAR(160) NOT NULL,
    position_no INT NOT NULL,
    body MEDIUMTEXT NOT NULL,
    study_day CHAR(10) NOT NULL,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    skill_id VARCHAR(160),
    minutes INT,
    work_url TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    CHECK (minutes IS NULL OR minutes BETWEEN 1 AND 1440),
    FOREIGN KEY (user_id) REFERENCES zh_journal(user_id),
    FOREIGN KEY (user_id, skill_id) REFERENCES zh_skill(user_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS zh_related (
    user_id BIGINT NOT NULL,
    entry_id VARCHAR(160) NOT NULL,
    skill_id VARCHAR(160) NOT NULL,
    position_no INT NOT NULL,
    PRIMARY KEY (user_id, entry_id, skill_id),
    FOREIGN KEY (user_id, entry_id) REFERENCES zh_entry(user_id, id) ON DELETE CASCADE,
    FOREIGN KEY (user_id, skill_id) REFERENCES zh_skill(user_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
