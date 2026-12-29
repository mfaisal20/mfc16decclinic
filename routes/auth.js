const express = require('express');
const bcrypt = require('bcryptjs');
const appointmentService = require('../services/appointmentService');

const router = express.Router();

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  next();
}

router.get('/register', (req, res) => {
  if (req.session.user) return res.redirect('/my-appointments');
  res.render('register', {
    pageTitle: 'Register | Lakeside Medical Clinic',
    clinicName: 'Lakeside Medical Clinic',
    errors: {},
    values: {},
  });
});

router.post('/register', async (req, res) => {
  const values = {
    name: (req.body.name || '').trim(),
    email: (req.body.email || '').trim().toLowerCase(),
    password: req.body.password || '',
  };
  const errors = {};

  if (values.name.length < 2) errors.name = 'Please enter your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = 'Please enter a valid email address.';
  if (values.password.length < 8) errors.password = 'Password must be at least 8 characters.';

  if (!Object.keys(errors).length && await appointmentService.findUserByEmail(values.email)) {
    errors.email = 'An account with this email already exists.';
  }

  if (Object.keys(errors).length) {
    return res.status(400).render('register', {
      pageTitle: 'Register | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      errors,
      values,
    });
  }

  const passwordHash = bcrypt.hashSync(values.password, 12);
  const user = await appointmentService.createUser({
    name: values.name,
    email: values.email,
    passwordHash,
  });

  req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  req.session.save(() => res.redirect('/my-appointments'));
});

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/my-appointments');
  res.render('login', {
    pageTitle: 'Login | Lakeside Medical Clinic',
    clinicName: 'Lakeside Medical Clinic',
    errors: {},
    values: {},
  });
});

router.post('/login', async (req, res) => {
  const values = {
    email: (req.body.email || '').trim().toLowerCase(),
    password: req.body.password || '',
  };
  const user = await appointmentService.findUserByEmail(values.email);

  if (!user || !bcrypt.compareSync(values.password, user.passwordHash)) {
    return res.status(401).render('login', {
      pageTitle: 'Login | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      errors: { login: 'Email or password is incorrect.' },
      values,
    });
  }

  req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  req.session.save(() => res.redirect(user.role === 'admin' ? '/admin' : '/my-appointments'));
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

router.get('/my-appointments', requireLogin, async (req, res) => {
  const bookings = await appointmentService.getBookingsByEmail(req.session.user.email);
  res.render('my-appointments', {
    pageTitle: 'My Appointments | Lakeside Medical Clinic',
    clinicName: 'Lakeside Medical Clinic',
    bookings,
  });
});

router.post('/my-appointments/:id/cancel', requireLogin, async (req, res) => {
  await appointmentService.updateStatus(req.params.id, 'Cancelled', req.session.user.email);
  res.redirect('/my-appointments');
});

module.exports = router;
