-- V1__create_properties_table.sql

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    host_id UUID NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    address VARCHAR(100) NOT NULL,
    price_per_night NUMERIC(12, 2) NOT NULL,
    max_guests INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT properties_price_check CHECK (price_per_night >= 0),
    CONSTRAINT properties_max_guests_check CHECK (max_guests > 0),
    CONSTRAINT properties_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'SUSPENDED'))
);

CREATE INDEX properties_host_id_idx ON properties (host_id);
CREATE INDEX properties_status_idx ON properties (status);