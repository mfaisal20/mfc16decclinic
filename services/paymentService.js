async function verifyCheckoutSession(sessionId, stripe, appointmentService) {
  if (!appointmentService) {
    appointmentService = require('./appointmentService');
  }
  const booking = await appointmentService.findBookingByStripeSessionId(sessionId);
  if (!booking) return { paid: false, booking: null };

  const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId);
  if (checkoutSession.payment_status !== 'paid') {
    return { paid: false, booking };
  }

  await appointmentService.markBookingBooked(booking.id);
  return {
    paid: true,
    booking: await appointmentService.findBookingByStripeSessionId(sessionId),
  };
}

module.exports = { verifyCheckoutSession };
