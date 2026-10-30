-- V3__create_bookings_table.sql

CREATE TABLE bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    guest_id UUID NOT NULL,
    check_in DATE NOT NULL,
    check_out DATE NOT NULL,
    guest_count INTEGER NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_PAYMENT',
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT bookings_property_fk 
        FOREIGN KEY (property_id) REFERENCES properties (id),
    CONSTRAINT bookings_dates_check CHECK (check_out > check_in),
    CONSTRAINT bookings_guest_count_check CHECK (guest_count > 0),
    CONSTRAINT bookings_total_amount_check CHECK (total_amount >= 0),
    CONSTRAINT bookings_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
    CONSTRAINT bookings_status_check 
        CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'EXPIRED')),
    CONSTRAINT bookings_payment_status_check 
        CHECK (payment_status IN ('UNPAID', 'PENDING', 'PAID', 'REFUNDED', 'FAILED')),
        
    -- The double-booking prevention constraint (built inline)
    CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
        property_id WITH =,
        daterange(check_in, check_out, '[)') WITH &&
    ) WHERE (status IN ('PENDING_PAYMENT', 'CONFIRMED'))
);

CREATE INDEX bookings_property_id_idx ON bookings (property_id);
CREATE INDEX bookings_guest_id_idx ON bookings (guest_id);
CREATE INDEX bookings_status_idx ON bookings (status);