const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

if (fs.existsSync(path.join(__dirname, '..', '.env'))) {
  process.loadEnvFile(path.join(__dirname, '..', '.env'));
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing. Add the Neon Postgres connection string to .env.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "users" (
      "id" SERIAL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL UNIQUE,
      "passwordHash" TEXT NOT NULL,
      "role" TEXT NOT NULL DEFAULT 'patient',
      "createdAt" TEXT NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS "appointments" (
      "id" SERIAL PRIMARY KEY,
      "specialty" TEXT NOT NULL,
      "doctor" TEXT NOT NULL,
      "appointmentDateTime" TEXT NOT NULL,
      "patientName" TEXT NOT NULL,
      "patientPhone" TEXT NOT NULL,
      "patientEmail" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'Booked',
      "createdAt" TEXT NOT NULL,
      "stripeSessionId" TEXT
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS "session" (
      "sid" VARCHAR NOT NULL PRIMARY KEY,
      "sess" JSON NOT NULL,
      "expire" TIMESTAMP(6) NOT NULL
    )
  `);

  await pool.query('CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire")');

  await pool.query(`
    ALTER TABLE "users"
    ADD COLUMN IF NOT EXISTS "role" TEXT NOT NULL DEFAULT 'patient'
  `);

  await pool.query(`
    ALTER TABLE "appointments"
    ADD COLUMN IF NOT EXISTS "stripeSessionId" TEXT
  `);
}

module.exports = { pool, initializeDatabase };
