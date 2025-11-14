const { Client } = require('pg');
require('dotenv').config();

const PG_USER = process.env.PG_USER || 'postgres';
const PG_PASSWORD = process.env.PG_PASSWORD || '';
const PG_HOST = process.env.PG_HOST || 'localhost';
const PG_PORT = process.env.PG_PORT || 5432;
const PG_DATABASE = process.env.PG_DATABASE || 'biometric_system_db';

async function ensureDatabase() {
  const maintenanceDb = process.env.PG_MAINTENANCE_DB || 'postgres';
  const client = new Client({
    user: PG_USER,
    host: PG_HOST,
    database: maintenanceDb,
    password: PG_PASSWORD,
    port: PG_PORT,
  });

  try {
    await client.connect();
    const res = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [PG_DATABASE]);
    if (res.rowCount === 0) {
      try {
        await client.query(`CREATE DATABASE \"${PG_DATABASE}\"`);
        console.log(`Created database '${PG_DATABASE}'`);
      } catch (createErr) {
        console.warn(`Unable to create database '${PG_DATABASE}':`, createErr.message || createErr);
      }
    } else {
      // database already exists
    }
  } catch (err) {
    console.warn('Could not connect to maintenance Postgres DB to ensure target database exists:', err.message || err);
  } finally {
    try { await client.end(); } catch (e) { /* ignore */ }
  }
}

module.exports = { ensureDatabase };
