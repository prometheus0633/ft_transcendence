-- Dates sold through the booking service are tracked as blocks instead of being
-- carved out of property_availability. Hosts can then edit their open ranges
-- (including ranges spanning a booking) without ever reopening a sold night, and
-- a cancellation only has to delete the block.
CREATE TABLE property_booking_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    booking_id UUID NOT NULL,
    available_from DATE NOT NULL,
    available_to DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT property_booking_blocks_property_fk
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE,
    CONSTRAINT property_booking_blocks_dates_check CHECK (available_to > available_from),
    CONSTRAINT property_booking_blocks_booking_unique UNIQUE (property_id, booking_id)
);

CREATE INDEX property_booking_blocks_property_id_idx
    ON property_booking_blocks (property_id);
