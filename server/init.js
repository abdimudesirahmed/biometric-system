const pool = require('./db');

async function init() {
  // Create users table first (no dependencies)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      dob DATE,
      email TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      status_note TEXT,
      status_updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';`);
  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage
        WHERE table_name = 'users' AND constraint_name = 'users_status_check'
      ) THEN
        ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('pending', 'approved', 'rejected'));
      END IF;
    END$$;
  `);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS status_note TEXT;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);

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

  // Admin-specific tables
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      dob DATE,
      email TEXT UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_biometric_templates (
      id SERIAL PRIMARY KEY,
      admin_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('face', 'fingerprint', 'iris')),
      template BYTEA NOT NULL,
      model JSONB,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(admin_id, type)
    );
  `);

  await pool.query(`ALTER TABLE admin_biometric_templates ADD COLUMN IF NOT EXISTS model JSONB;`);

  // Announcements table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS announcements (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Check-ins table for cafeteria access (meal-per-day control)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS checkins (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      meal TEXT NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'dinner')),
      checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // eslint-disable-next-line no-console
  console.log('✓ Database tables initialized successfully');
}

module.exports = { init };







