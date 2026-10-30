DROP INDEX IF EXISTS properties_location_idx;

ALTER TABLE properties
    DROP COLUMN IF EXISTS city,
    DROP COLUMN IF EXISTS country;

DROP TABLE IF EXISTS property_amenities;
DROP TABLE IF EXISTS amenities;
