const pool = require('./db');

async function init() {
  // Create users table first (no dependencies)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      dob DATE,
      email TEXT UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Create biometric_templates table (depends on users)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS biometric_templates (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('face', 'fingerprint', 'iris')),
      template BYTEA NOT NULL,
      -- 'model' holds a precomputed, serialized biometric representation (JSON) to speed matching
      model JSONB,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, type)
    );
  `);

  // Ensure the `model` column exists for older DBs
  await pool.query(`ALTER TABLE biometric_templates ADD COLUMN IF NOT EXISTS model JSONB;`);

  // eslint-disable-next-line no-console
  console.log('✓ Database tables initialized successfully');
}

module.exports = { init };







