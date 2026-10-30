-- V2__create_property_images_table.sql

CREATE TABLE property_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    image_url VARCHAR(2048) NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT property_images_property_fk 
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE,
    CONSTRAINT property_images_display_order_check CHECK (display_order >= 0)
);

CREATE INDEX property_images_property_id_idx ON property_images (property_id);