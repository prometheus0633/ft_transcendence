-- Property ownership and availability are authoritative in the property service.
-- Do not enforce a foreign key to a local, stale copy of the property catalog.
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_property_fk;
ALTER TABLE properties RENAME COLUMN host_id TO owner_id;
ALTER INDEX IF EXISTS properties_host_id_idx RENAME TO properties_owner_id_idx;
ALTER TABLE property_availability
    DROP CONSTRAINT IF EXISTS property_availability_dates_check;
ALTER TABLE property_availability
    ADD CONSTRAINT property_availability_dates_check
    CHECK (available_to > available_from);
