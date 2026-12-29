const express = require('express');
const Stripe = require('stripe');
const appointmentService = require('../services/appointmentService');
const paymentService = require('../services/paymentService');

const router = express.Router();

const doctors = {
  'General Physician': 'Dr. Sara Ahmed',
  ENT: 'Dr. Omar Khan',
  Dentist: 'Dr. Lina Haddad',
  Cardiologist: 'Dr. Raj Mehta',
};

const specialties = Object.keys(doctors);

function toDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
  ) return null;

  return date;
}

function formatDate(value) {
  const date = toDate(value);
  if (!date) return value;

  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

router.get('/booking', (req, res) => {
  const now = new Date();
  const minDate = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');

  const timeSlots = [];
  for (let minutes = 9 * 60; minutes <= 21 * 60; minutes += 30) {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    const hour12 = hour % 12 || 12;
    const period = hour < 12 ? 'AM' : 'PM';
    timeSlots.push({
      value: `${hour}:${String(minute).padStart(2, '0')}`,
      label: `${hour12}:${String(minute).padStart(2, '0')} ${period}`,
    });
  }

  res.render('booking', {
    pageTitle: 'Book an Appointment | Lakeside Medical Clinic',
    clinicName: 'Lakeside Medical Clinic',
    specialties,
    doctors,
    minDate,
    timeSlots,
    errors: {},
    values: req.session.user ? { email: req.session.user.email, patientName: req.session.user.name } : {},
  });
});

router.post('/booking/confirm', async (req, res) => {
  const values = {
    specialty: (req.body.specialty || '').trim(),
    doctor: (req.body.doctor || '').trim(),
    date: (req.body.date || '').trim(),
    time: (req.body.time || '').trim(),
    patientName: (req.body.patientName || '').trim(),
    phone: (req.body.phone || '').trim(),
    email: (req.body.email || '').trim(),
  };
  const errors = {};

  if (!specialties.includes(values.specialty)) {
    errors.specialty = 'Please choose a specialty.';
  }

  if (values.specialty && doctors[values.specialty] !== values.doctor) {
    errors.doctor = 'Please choose the doctor for the selected specialty.';
  }

  const selectedDate = toDate(values.date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (!selectedDate) {
    errors.date = 'Please choose a valid date.';
  } else if (selectedDate < today) {
    errors.date = 'Please choose today or a future date.';
  } else if (selectedDate.getDay() === 0) {
    errors.date = 'The clinic is closed on Sundays.';
  }

  const validTimes = [];
  for (let minutes = 9 * 60; minutes <= 21 * 60; minutes += 30) {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    validTimes.push(`${hour}:${String(minute).padStart(2, '0')}`);
  }

  if (!validTimes.includes(values.time)) {
    errors.time = 'Please choose an available time slot.';
  }

  if (!values.patientName || values.patientName.length < 2) {
    errors.patientName = 'Please enter the patient name.';
  }

  if (!/^\+?[0-9 ()-]{7,20}$/.test(values.phone)) {
    errors.phone = 'Please enter a valid phone number.';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.email = 'Please enter a valid email address.';
  }

  const now = new Date();
  const minDate = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');

  if (Object.keys(errors).length) {
    const timeSlots = [];
    for (let minutes = 9 * 60; minutes <= 21 * 60; minutes += 30) {
      const hour = Math.floor(minutes / 60);
      const minute = minutes % 60;
      const hour12 = hour % 12 || 12;
      const period = hour < 12 ? 'AM' : 'PM';
      timeSlots.push({
        value: `${hour}:${String(minute).padStart(2, '0')}`,
        label: `${hour12}:${String(minute).padStart(2, '0')} ${period}`,
      });
    }

    return res.status(400).render('booking', {
      pageTitle: 'Book an Appointment | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      specialties,
      doctors,
      minDate,
      timeSlots,
      errors,
      values,
    });
  }

  const savedBooking = await appointmentService.createBooking({
    specialty: values.specialty,
    doctor: values.doctor,
    appointmentDateTime: `${values.date} ${values.time}:00`,
    patientName: values.patientName,
    patientPhone: values.phone,
    patientEmail: values.email,
  });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !secretKey.startsWith('sk_test_')) {
    return res.status(400).render('booking-payment-error', {
      pageTitle: 'Stripe Test Key Required | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      message: 'Stripe checkout is unavailable: STRIPE_SECRET_KEY must be a Stripe test key starting with sk_test_.',
      booking: savedBooking,
    });
  }

  try {
    const stripe = new Stripe(secretKey);
    const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: values.email,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'aed',
          unit_amount: 10000,
          product_data: {
            name: 'Refundable consultation deposit',
            description: 'AED 100 refundable consultation deposit',
          },
        },
      }],
      metadata: {
        appointmentId: String(savedBooking.id),
        specialty: values.specialty,
      },
      success_url: `${baseUrl}/booking-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/booking`,
    });

    await appointmentService.setStripeSessionId(savedBooking.id, session.id);
    return res.redirect(303, session.url);
  } catch (error) {
    console.error('Stripe checkout creation failed:', error.message);
    return res.status(502).render('booking-payment-error', {
      pageTitle: 'Checkout Error | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      message: 'We could not start Stripe Checkout. Please try again; the appointment remains Pending.',
      booking: savedBooking,
    });
  }
});

router.get('/booking-success', async (req, res) => {
  const sessionId = (req.query.session_id || '').trim();
  if (!sessionId) {
    return res.status(400).render('booking-success', {
      pageTitle: 'Payment Not Completed | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      paid: false,
      booking: null,
    });
  }

  const booking = await appointmentService.findBookingByStripeSessionId(sessionId);
  if (!booking) {
    return res.status(404).render('booking-success', {
      pageTitle: 'Payment Not Completed | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      paid: false,
      booking: null,
    });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !secretKey.startsWith('sk_test_')) {
    return res.status(400).render('booking-success', {
      pageTitle: 'Payment Not Completed | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      paid: false,
      booking,
    });
  }

  try {
    const stripe = new Stripe(secretKey);
    const result = await paymentService.verifyCheckoutSession(sessionId, stripe);

    if (result.paid) {
      return res.render('booking-success', {
        pageTitle: 'Payment Confirmed | Lakeside Medical Clinic',
        clinicName: 'Lakeside Medical Clinic',
        paid: true,
        booking: result.booking,
      });
    }

    return res.render('booking-success', {
      pageTitle: 'Payment Not Completed | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      paid: false,
      booking: result.booking,
    });
  } catch (error) {
    console.error('Stripe payment verification failed:', error.message);
    return res.status(502).render('booking-success', {
      pageTitle: 'Payment Verification Error | Lakeside Medical Clinic',
      clinicName: 'Lakeside Medical Clinic',
      paid: false,
      booking,
    });
  }
});

module.exports = router;
