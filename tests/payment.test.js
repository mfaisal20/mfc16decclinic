const test = require('node:test');
const assert = require('node:assert/strict');

const paymentService = require('../services/paymentService');

function createFakeAppointmentService(initialBooking) {
  let booking = initialBooking ? { ...initialBooking } : null;
  return {
    findBookingByStripeSessionId: async (sessionId) => {
      return booking && booking.stripeSessionId === sessionId ? { ...booking } : null;
    },
    markBookingBooked: async (id) => {
      if (booking && booking.id === id) booking.status = 'Booked';
    },
  };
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
  const fakeService = createFakeAppointmentService({
    id: 1,
    status: 'Pending',
    stripeSessionId: 'cs_paid_test',
  });
  const result = await paymentService.verifyCheckoutSession(
    'cs_paid_test',
    fakeStripe('paid', retrieveCalls),
    fakeService,
  );

  assert.equal(result.paid, true);
  assert.equal(result.booking.status, 'Booked');
  assert.deepEqual(retrieveCalls, ['cs_paid_test']);
});

test('unpaid session stays Pending', async () => {
  const fakeService = createFakeAppointmentService({
    id: 2,
    status: 'Pending',
    stripeSessionId: 'cs_unpaid_test',
  });
  const result = await paymentService.verifyCheckoutSession(
    'cs_unpaid_test',
    fakeStripe('unpaid', []),
    fakeService,
  );

  assert.equal(result.paid, false);
  assert.equal(result.booking.status, 'Pending');
});

test('unknown session id changes nothing', async () => {
  const retrieveCalls = [];
  const fakeService = createFakeAppointmentService(null);
  const result = await paymentService.verifyCheckoutSession(
    'cs_unknown_test',
    fakeStripe('paid', retrieveCalls),
    fakeService,
  );

  assert.equal(result.paid, false);
  assert.equal(result.booking, null);
  assert.deepEqual(retrieveCalls, []);
});

test('loading the success check twice still leaves one Booked appointment', async () => {
  const fakeService = createFakeAppointmentService({
    id: 3,
    status: 'Pending',
    stripeSessionId: 'cs_repeat_test',
  });
  const stripe = fakeStripe('paid', []);

  const first = await paymentService.verifyCheckoutSession('cs_repeat_test', stripe, fakeService);
  const second = await paymentService.verifyCheckoutSession('cs_repeat_test', stripe, fakeService);
  const repeatBooking = await fakeService.findBookingByStripeSessionId('cs_repeat_test');

  assert.equal(first.paid, true);
  assert.equal(second.paid, true);
  assert.equal(repeatBooking.status, 'Booked');
});
