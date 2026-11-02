CREATE TABLE properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    address VARCHAR(200) NOT NULL,
    price_per_night NUMERIC(12, 2) NOT NULL,
    max_guests INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT properties_price_check CHECK (price_per_night > 0),
    CONSTRAINT properties_max_guests_check CHECK (max_guests > 0),
    CONSTRAINT properties_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'SUSPENDED'))
);

CREATE INDEX properties_owner_id_idx ON properties (owner_id);
CREATE INDEX properties_status_idx ON properties (status);

CREATE TABLE property_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    image_url VARCHAR(2048) NOT NULL,
    display_order INTEGER NOT NULL,
    CONSTRAINT property_images_property_fk
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE
);

CREATE INDEX property_images_property_id_idx ON property_images (property_id);

CREATE TABLE property_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    available_from DATE NOT NULL,
    available_to DATE NOT NULL,
    CONSTRAINT property_availability_property_fk
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE,
    CONSTRAINT property_availability_dates_check CHECK (available_to > available_from)
);

CREATE INDEX property_availability_property_id_idx
    ON property_availability (property_id);
