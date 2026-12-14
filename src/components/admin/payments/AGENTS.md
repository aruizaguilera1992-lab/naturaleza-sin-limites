# Payment collections
- Use BookingCollections for final collections in bookings, attendees and accepted private sheets; server RPCs recalculate the exact balance and serialize external receipts per booking/environment. Why: browser amounts must never become a final Stripe charge and partial retries must not duplicate receipts.
- Final payments acknowledge money only and must not re-confirm dates/seats or request a dossier. Why: confirmed private bookings without a deposit have no previous payment to distinguish the final charge.
- Key collection sessions by bookingId and reset every transient field on close; receipt sends must include the matching bookingId. Why: a previous booking must never leak its QR, form, retirement confirmation or email recipient into another booking.
