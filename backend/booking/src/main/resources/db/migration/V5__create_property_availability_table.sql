-- V5__create_property_availability_table.sql

CREATE TABLE property_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    available_from DATE NOT NULL,
    available_to DATE NOT NULL,
    CONSTRAINT property_availability_property_fk 
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE,
    CONSTRAINT property_availability_dates_check 
        CHECK (available_to >= available_from)
);

CREATE INDEX property_availability_property_id_idx ON property_availability (property_id);