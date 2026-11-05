ALTER TABLE properties
    ADD COLUMN property_type VARCHAR(30) NOT NULL DEFAULT 'APARTMENT',
    ADD COLUMN bedrooms INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN bathrooms NUMERIC(4, 1) NOT NULL DEFAULT 1,
    ADD COLUMN cleaning_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN currency CHAR(3) NOT NULL DEFAULT 'USD',
    ADD COLUMN check_in_time TIME NOT NULL DEFAULT '15:00:00',
    ADD COLUMN check_out_time TIME NOT NULL DEFAULT '11:00:00',
    ADD COLUMN instant_booking BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN cancellation_policy VARCHAR(20) NOT NULL DEFAULT 'FLEXIBLE';

ALTER TABLE properties
    ADD CONSTRAINT properties_bedrooms_check CHECK (bedrooms > 0),
    ADD CONSTRAINT properties_bathrooms_check CHECK (bathrooms > 0),
    ADD CONSTRAINT properties_cleaning_fee_check CHECK (cleaning_fee >= 0),
    ADD CONSTRAINT properties_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
    ADD CONSTRAINT properties_cancellation_policy_check
        CHECK (cancellation_policy IN ('FLEXIBLE', 'MODERATE', 'STRICT'));

CREATE INDEX properties_type_idx ON properties (property_type);
CREATE INDEX properties_price_idx ON properties (price_per_night);

CREATE TABLE property_amenities (
    property_id UUID NOT NULL,
    amenity VARCHAR(80) NOT NULL,
    CONSTRAINT property_amenities_pk PRIMARY KEY (property_id, amenity),
    CONSTRAINT property_amenities_property_fk
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE
);
