-- Guest reviews live with the listings they belong to. A review always points
-- at the booking that earned it, which is what makes "verified stay" possible;
-- the booking itself stays owned by the booking service.
CREATE TABLE property_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    booking_id UUID NOT NULL,
    guest_id UUID NOT NULL,
    guest_name VARCHAR(120) NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT property_reviews_property_fk
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE,
    CONSTRAINT property_reviews_booking_unique UNIQUE (booking_id),
    CONSTRAINT property_reviews_rating_check CHECK (rating BETWEEN 1 AND 5)
);

CREATE INDEX property_reviews_property_id_idx ON property_reviews (property_id);

-- Denormalised so every listing payload carries its score without a join or a
-- second call from the browser.
ALTER TABLE properties ADD COLUMN rating_average NUMERIC(3, 2);
ALTER TABLE properties ADD COLUMN review_count INTEGER NOT NULL DEFAULT 0;
