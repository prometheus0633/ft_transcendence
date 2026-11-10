-- Bookings are now requests: a new stay waits for the host in PENDING_HOST and
-- becomes CONFIRMED or DECLINED once the host answers.
--
-- Existing rows were created by the old flow, which confirmed immediately, so
-- there is nothing to migrate except the placeholder paid-pending state.

UPDATE bookings SET status = 'PENDING_HOST' WHERE status = 'PENDING_PAYMENT';

ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings
    ADD CONSTRAINT bookings_status_check
    CHECK (status IN ('PENDING_PAYMENT', 'PENDING_HOST', 'CONFIRMED', 'CANCELLED',
                      'DECLINED', 'COMPLETED', 'EXPIRED'));

-- An unanswered request must also block the nights, otherwise two guests can
-- hold the same dates while the host decides.
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_no_overlap;
ALTER TABLE bookings
    ADD CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
        property_id WITH =,
        daterange(check_in, check_out, '[)') WITH &&
    ) WHERE (status IN ('PENDING_PAYMENT', 'PENDING_HOST', 'CONFIRMED'));

ALTER TABLE booking_status_history
    DROP CONSTRAINT IF EXISTS booking_status_history_old_status_check;
ALTER TABLE booking_status_history
    ADD CONSTRAINT booking_status_history_old_status_check
    CHECK (old_status IS NULL OR old_status IN ('PENDING_PAYMENT', 'PENDING_HOST', 'CONFIRMED',
                                                'CANCELLED', 'DECLINED', 'COMPLETED', 'EXPIRED'));

ALTER TABLE booking_status_history
    DROP CONSTRAINT IF EXISTS booking_status_history_new_status_check;
ALTER TABLE booking_status_history
    ADD CONSTRAINT booking_status_history_new_status_check
    CHECK (new_status IN ('PENDING_PAYMENT', 'PENDING_HOST', 'CONFIRMED',
                          'CANCELLED', 'DECLINED', 'COMPLETED', 'EXPIRED'));
