CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
    last_login_at TEXT,
    created_at TEXT NOT NULL
);

-- One row per issued access token (JWT `jti`), so sign-out and admin
-- deactivation revoke tokens immediately.
CREATE TABLE IF NOT EXISTS auth_sessions (
    jti TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    risk_level TEXT NOT NULL DEFAULT 'moderate' CHECK (risk_level IN ('conservative','moderate','aggressive')),
    investment_horizon TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portfolios (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portfolio_holdings (
    id INTEGER PRIMARY KEY,
    portfolio_id INTEGER NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
    ticker TEXT NOT NULL,
    quantity REAL NOT NULL CHECK (quantity > 0),
    average_cost REAL NOT NULL CHECK (average_cost >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (portfolio_id, ticker)
);

CREATE TABLE IF NOT EXISTS model_versions (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    version TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('candidate','active','previous','rejected')),
    artifact_path TEXT NOT NULL,
    feature_schema_version TEXT NOT NULL,
    training_period_start TEXT,
    training_period_end TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (name, version)
);

-- Only one active version across all names in the single-predictor MVP.
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_model
ON model_versions(status) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    model_version_id INTEGER NOT NULL REFERENCES model_versions(id),
    ticker TEXT NOT NULL,
    as_of_session TEXT NOT NULL,
    target_session TEXT NOT NULL,
    as_of_close REAL NOT NULL CHECK (as_of_close > 0),
    predicted_direction INTEGER NOT NULL CHECK (predicted_direction IN (0,1)),
    probability_up REAL NOT NULL CHECK (probability_up >= 0 AND probability_up <= 1),
    is_calibrated INTEGER NOT NULL DEFAULT 0 CHECK (is_calibrated IN (0,1)),
    feature_schema_version TEXT NOT NULL,
    feature_snapshot_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, ticker, as_of_session, model_version_id)
);

CREATE TABLE IF NOT EXISTS prediction_outcomes (
    prediction_id INTEGER PRIMARY KEY REFERENCES predictions(id) ON DELETE CASCADE,
    target_close REAL NOT NULL CHECK (target_close > 0),
    actual_direction INTEGER NOT NULL CHECK (actual_direction IN (0,1)),
    actual_return REAL NOT NULL,
    is_correct INTEGER NOT NULL CHECK (is_correct IN (0,1)),
    evaluated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS model_metrics (
    id INTEGER PRIMARY KEY,
    model_version_id INTEGER NOT NULL REFERENCES model_versions(id) ON DELETE CASCADE,
    split_name TEXT NOT NULL CHECK (split_name IN ('train','validation','test','rolling-live')),
    evaluation_start TEXT,
    evaluation_end TEXT,
    n_observations INTEGER NOT NULL CHECK (n_observations >= 0),
    accuracy REAL,
    precision_score REAL,
    recall_score REAL,
    f1 REAL,
    backtest_return REAL,
    max_drawdown REAL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS experiences (
    id INTEGER PRIMARY KEY,
    prediction_id INTEGER NOT NULL UNIQUE REFERENCES predictions(id) ON DELETE CASCADE,
    vector_id INTEGER NOT NULL UNIQUE,
    indexed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_predictions_user_created ON predictions(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_predictions_target ON predictions(target_session);
CREATE INDEX IF NOT EXISTS idx_portfolios_user ON portfolios(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

-- Authentication activity for administrator oversight. No passwords or IP addresses.
CREATE TABLE IF NOT EXISTS login_events (
    id INTEGER PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    email TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('success','failed','blocked','disabled')),
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_events_created ON login_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_events_email_created ON login_events(email, created_at DESC);

CREATE TABLE auth_limits (
    key TEXT NOT NULL, bucket INTEGER NOT NULL, n INTEGER NOT NULL,
    PRIMARY KEY(key,bucket)
);
CREATE INDEX idx_limits_bucket ON auth_limits(bucket);
CREATE INDEX idx_auth_expiry ON auth_sessions(expires_at);
CREATE TRIGGER create_workspace AFTER INSERT ON users BEGIN
  INSERT INTO user_preferences(user_id,risk_level,investment_horizon,updated_at)
  VALUES(NEW.id,'moderate','long-term',NEW.created_at);
  INSERT INTO portfolios(user_id,name,created_at) VALUES(NEW.id,'My Portfolio',NEW.created_at);
END;
