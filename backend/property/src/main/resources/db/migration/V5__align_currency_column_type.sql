ALTER TABLE properties
    ALTER COLUMN currency TYPE VARCHAR(3)
    USING TRIM(currency);
