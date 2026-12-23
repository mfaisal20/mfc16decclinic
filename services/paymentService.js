const appointmentService = require('./appointmentService');

async function verifyCheckoutSession(sessionId, stripe) {
  const booking = appointmentService.findBookingByStripeSessionId(sessionId);
  if (!booking) return { paid: false, booking: null };

  const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId);
  if (checkoutSession.payment_status !== 'paid') {
    return { paid: false, booking };
  }

  appointmentService.markBookingBooked(booking.id);
  return {
    paid: true,
    booking: appointmentService.findBookingByStripeSessionId(sessionId),
  };
}

module.exports = { verifyCheckoutSession };
