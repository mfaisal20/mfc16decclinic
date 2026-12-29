const db = require('../data/db');

const createBookingStatement = db.prepare(`
  INSERT INTO appointments (
    specialty,
    doctor,
    appointmentDateTime,
    patientName,
    patientPhone,
    patientEmail,
    status,
    createdAt
  ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)
`);

const getBookingsByEmailStatement = db.prepare(`
  SELECT * FROM appointments
  WHERE patientEmail = ?
  ORDER BY datetime(appointmentDateTime) DESC, id DESC
`);

const setStripeSessionStatement = db.prepare(`
  UPDATE appointments
  SET stripeSessionId = ?
  WHERE id = ?
`);

const findBookingByStripeSessionStatement = db.prepare(`
  SELECT * FROM appointments
  WHERE stripeSessionId = ?
`);

const markBookingBookedStatement = db.prepare(`
  UPDATE appointments
  SET status = 'Booked'
  WHERE id = ? AND status = 'Pending'
`);

const getBookingsByDateStatement = db.prepare(`
  SELECT * FROM appointments
  WHERE appointmentDateTime LIKE ?
  ORDER BY appointmentDateTime ASC
`);

const updateStatusStatement = db.prepare(`
  UPDATE appointments
  SET status = ?
  WHERE id = ? AND patientEmail = ?
`);

const findUserByEmailStatement = db.prepare(`
  SELECT id, name, email, passwordHash, role, createdAt
  FROM users
  WHERE email = ?
`);

const createUserStatement = db.prepare(`
  INSERT INTO users (name, email, passwordHash, role, createdAt)
  VALUES (?, ?, ?, ?, ?)
`);

function createBooking({
  specialty,
  doctor,
  appointmentDateTime,
  patientName,
  patientPhone,
  patientEmail,
}) {
  const createdAt = new Date().toISOString();
  const result = createBookingStatement.run(
    specialty,
    doctor,
    appointmentDateTime,
    patientName,
    patientPhone,
    patientEmail,
    createdAt,
  );

  return db.prepare('SELECT * FROM appointments WHERE id = ?').get(Number(result.lastInsertRowid));
}

function getBookingsByEmail(email) {
  return getBookingsByEmailStatement.all(email);
}

function setStripeSessionId(id, stripeSessionId) {
  return setStripeSessionStatement.run(stripeSessionId, Number(id));
}

function findBookingByStripeSessionId(stripeSessionId) {
  return findBookingByStripeSessionStatement.get(stripeSessionId);
}

function markBookingBooked(id) {
  return markBookingBookedStatement.run(Number(id));
}

function getBookingsByDate(date) {
  return getBookingsByDateStatement.all(`${date}%`);
}

function updateStatus(id, status, patientEmail) {
  return updateStatusStatement.run(status, Number(id), patientEmail);
}

function getAppointmentsByFilters({ date = '', doctor = '', status = '', search = '' }) {
  const clauses = [];
  const params = [];

  if (date) { clauses.push('appointmentDateTime LIKE ?'); params.push(`${date}%`); }
  if (doctor) { clauses.push('doctor = ?'); params.push(doctor); }
  if (status) { clauses.push('status = ?'); params.push(status); }
  if (search) {
    clauses.push('(patientName LIKE ? OR patientPhone LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`
    SELECT * FROM appointments
    ${where}
    ORDER BY datetime(appointmentDateTime) DESC, id DESC
  `).all(...params);
}

function getAppointmentsForDate(date) {
  return db.prepare(`
    SELECT * FROM appointments
    WHERE appointmentDateTime LIKE ?
    ORDER BY datetime(appointmentDateTime) ASC, doctor ASC
  `).all(`${date}%`);
}

function updateAppointmentStatus(id, status) {
  return db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(status, Number(id));
}

function getDistinctDoctors() {
  return db.prepare('SELECT DISTINCT doctor FROM appointments ORDER BY doctor ASC').all().map((row) => row.doctor);
}

function findUserByEmail(email) {
  return findUserByEmailStatement.get(email);
}

function createUser({ name, email, passwordHash, role = 'patient' }) {
  const createdAt = new Date().toISOString();
  const result = createUserStatement.run(name, email, passwordHash, role, createdAt);
  return db.prepare('SELECT id, name, email, role, createdAt FROM users WHERE id = ?').get(Number(result.lastInsertRowid));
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
