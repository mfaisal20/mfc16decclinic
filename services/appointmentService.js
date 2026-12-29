const { pool } = require('../data/db');

async function createBooking({ specialty, doctor, appointmentDateTime, patientName, patientPhone, patientEmail }) {
  const createdAt = new Date().toISOString();
  const result = await pool.query(`
    INSERT INTO "appointments" (
      "specialty", "doctor", "appointmentDateTime", "patientName",
      "patientPhone", "patientEmail", "status", "createdAt"
    ) VALUES ($1, $2, $3, $4, $5, $6, 'Pending', $7)
    RETURNING *
  `, [specialty, doctor, appointmentDateTime, patientName, patientPhone, patientEmail, createdAt]);
  return result.rows[0];
}

async function getBookingsByEmail(email) {
  const result = await pool.query(`
    SELECT * FROM "appointments"
    WHERE "patientEmail" = $1
    ORDER BY "appointmentDateTime" DESC, "id" DESC
  `, [email]);
  return result.rows;
}

async function setStripeSessionId(id, stripeSessionId) {
  return pool.query(`
    UPDATE "appointments"
    SET "stripeSessionId" = $1
    WHERE "id" = $2
  `, [stripeSessionId, Number(id)]);
}

async function findBookingByStripeSessionId(stripeSessionId) {
  const result = await pool.query(`
    SELECT * FROM "appointments"
    WHERE "stripeSessionId" = $1
  `, [stripeSessionId]);
  return result.rows[0] || null;
}

async function markBookingBooked(id) {
  return pool.query(`
    UPDATE "appointments"
    SET "status" = 'Booked'
    WHERE "id" = $1 AND "status" = 'Pending'
  `, [Number(id)]);
}

async function getBookingsByDate(date) {
  const result = await pool.query(`
    SELECT * FROM "appointments"
    WHERE "appointmentDateTime" LIKE $1
    ORDER BY "appointmentDateTime" ASC
  `, [`${date}%`]);
  return result.rows;
}

async function updateStatus(id, status, patientEmail) {
  return pool.query(`
    UPDATE "appointments"
    SET "status" = $1
    WHERE "id" = $2 AND "patientEmail" = $3
  `, [status, Number(id), patientEmail]);
}

async function getAppointmentsByFilters({ date = '', doctor = '', status = '', search = '' }) {
  const clauses = [];
  const params = [];
  function addParam(value) { params.push(value); return `$${params.length}`; }

  if (date) clauses.push(`"appointmentDateTime" LIKE ${addParam(`${date}%`)}`);
  if (doctor) clauses.push(`"doctor" = ${addParam(doctor)}`);
  if (status) clauses.push(`"status" = ${addParam(status)}`);
  if (search) {
    const first = addParam(`%${search}%`);
    const second = addParam(`%${search}%`);
    clauses.push(`("patientName" ILIKE ${first} OR "patientPhone" ILIKE ${second})`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await pool.query(`
    SELECT * FROM "appointments"
    ${where}
    ORDER BY "appointmentDateTime" DESC, "id" DESC
  `, params);
  return result.rows;
}

async function getAppointmentsForDate(date) {
  const result = await pool.query(`
    SELECT * FROM "appointments"
    WHERE "appointmentDateTime" LIKE $1
    ORDER BY "appointmentDateTime" ASC, "doctor" ASC
  `, [`${date}%`]);
  return result.rows;
}

async function updateAppointmentStatus(id, status) {
  return pool.query(`
    UPDATE "appointments"
    SET "status" = $1
    WHERE "id" = $2
  `, [status, Number(id)]);
}

async function getDistinctDoctors() {
  const result = await pool.query(`
    SELECT DISTINCT "doctor" FROM "appointments"
    ORDER BY "doctor" ASC
  `);
  return result.rows.map((row) => row.doctor);
}

async function findUserByEmail(email) {
  const result = await pool.query(`
    SELECT "id", "name", "email", "passwordHash", "role", "createdAt"
    FROM "users"
    WHERE "email" = $1
  `, [email]);
  return result.rows[0] || null;
}

async function createUser({ name, email, passwordHash, role = 'patient' }) {
  const createdAt = new Date().toISOString();
  const result = await pool.query(`
    INSERT INTO "users" ("name", "email", "passwordHash", "role", "createdAt")
    VALUES ($1, $2, $3, $4, $5)
    RETURNING "id", "name", "email", "role", "createdAt"
  `, [name, email, passwordHash, role, createdAt]);
  return result.rows[0];
}

module.exports = {
  createBooking,
  getBookingsByEmail,
  getBookingsByDate,
  setStripeSessionId,
  findBookingByStripeSessionId,
  markBookingBooked,
  updateStatus,
  getAppointmentsByFilters,
  getAppointmentsForDate,
  updateAppointmentStatus,
  getDistinctDoctors,
  findUserByEmail,
  createUser,
};
