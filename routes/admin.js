const express = require('express');
const appointmentService = require('../services/appointmentService');

const router = express.Router();

function requireAdmin(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  if (req.session.user.role !== 'admin') return res.status(403).send('Forbidden');
  next();
}

router.use('/admin', requireAdmin);

function dubaiToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

router.get('/admin', async (req, res) => {
  const today = dubaiToday();
  const todayAppointments = await appointmentService.getAppointmentsForDate(today);
  const doctors = new Map();

  todayAppointments.forEach((appointment) => {
    if (!doctors.has(appointment.doctor)) doctors.set(appointment.doctor, []);
    doctors.get(appointment.doctor).push(appointment);
  });

  const filters = {
    date: (req.query.date || '').trim(),
    doctor: (req.query.doctor || '').trim(),
    status: (req.query.status || '').trim(),
    search: (req.query.search || '').trim(),
  };

  res.render('admin', {
    pageTitle: 'Admin Dashboard | Lakeside Medical Clinic',
    clinicName: 'Lakeside Medical Clinic',
    today,
    todayCount: todayAppointments.length,
    doctorGroups: Array.from(doctors.entries()),
    allAppointments: await appointmentService.getAppointmentsByFilters(filters),
    doctorOptions: await appointmentService.getDistinctDoctors(),
    filters,
  });
});

router.post('/admin/appointments/:id/status', requireAdmin, async (req, res) => {
  const allowedStatuses = ['Arrived', 'Done', 'No-show', 'Cancelled'];
  const status = (req.body.status || '').trim();

  if (!allowedStatuses.includes(status)) return res.status(400).send('Invalid status');

  await appointmentService.updateAppointmentStatus(req.params.id, status);
  res.redirect(req.get('referer') || '/admin');
});

module.exports = router;
