const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'lakeside-payment-'));
const tempDatabase = path.join(tempDirectory, 'payment.test.db');
process.env.DB_PATH = tempDatabase;

const appointmentService = require('../services/appointmentService');
const paymentService = require('../services/paymentService');
const db = require('../data/db');

function createPendingBooking(sessionId) {
  const booking = appointmentService.createBooking({
    specialty: 'General Physician',
    doctor: 'Dr. Sara Ahmed',
    appointmentDateTime: '2026-12-24 09:00:00',
    patientName: 'Test Patient',
    patientPhone: '+971501234567',
    patientEmail: 'payment.test@example.com',
  });
  appointmentService.setStripeSessionId(booking.id, sessionId);
  return booking;
}

function fakeStripe(paymentStatus, retrieveCalls) {
  return {
    checkout: {
      sessions: {
        retrieve: async (sessionId) => {
          retrieveCalls.push(sessionId);
          return { id: sessionId, payment_status: paymentStatus };
        },
      },
    },
  };
}

test('paid session becomes Booked', async () => {
  const retrieveCalls = [];
  const booking = createPendingBooking('cs_paid_test');
  const result = await paymentService.verifyCheckoutSession('cs_paid_test', fakeStripe('paid', retrieveCalls));

  assert.equal(result.paid, true);
  assert.equal(result.booking.status, 'Booked');
  assert.equal(booking.status, 'Pending');
  assert.deepEqual(retrieveCalls, ['cs_paid_test']);
});

test('unpaid session stays Pending', async () => {
  createPendingBooking('cs_unpaid_test');
  const result = await paymentService.verifyCheckoutSession('cs_unpaid_test', fakeStripe('unpaid', []));

  assert.equal(result.paid, false);
  assert.equal(result.booking.status, 'Pending');
});

test('unknown session id changes nothing', async () => {
  const retrieveCalls = [];
  const result = await paymentService.verifyCheckoutSession('cs_unknown_test', fakeStripe('paid', retrieveCalls));

  assert.equal(result.paid, false);
  assert.equal(result.booking, null);
  assert.deepEqual(retrieveCalls, []);
});

test('loading the success check twice still leaves one Booked appointment', async () => {
  createPendingBooking('cs_repeat_test');
  const stripe = fakeStripe('paid', []);

  const first = await paymentService.verifyCheckoutSession('cs_repeat_test', stripe);
  const second = await paymentService.verifyCheckoutSession('cs_repeat_test', stripe);
  const repeatBooking = appointmentService.findBookingByStripeSessionId('cs_repeat_test');

  assert.equal(first.paid, true);
  assert.equal(second.paid, true);
  assert.equal(repeatBooking.status, 'Booked');
});

test.after(() => {
  db.close();
  fs.rmSync(tempDirectory, { recursive: true, force: true });
});
