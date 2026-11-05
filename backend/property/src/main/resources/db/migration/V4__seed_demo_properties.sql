INSERT INTO properties (
    id, owner_id, title, description, address, price_per_night, max_guests,
    status, property_type, bedrooms, bathrooms, cleaning_fee, currency,
    check_in_time, check_out_time, instant_booking, cancellation_policy
)
VALUES
(
    '21111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    'Sunlit Ocean Apartment',
    'A bright two-bedroom apartment with a balcony, ocean views, and a fully equipped kitchen.',
    '12 Ocean Avenue, Agadir',
    95.00, 4, 'PUBLISHED', 'APARTMENT', 2, 1.5, 25.00, 'USD',
    '15:00:00', '11:00:00', TRUE, 'FLEXIBLE'
),
(
    '22222222-2222-4222-8222-222222222222',
    '11111111-1111-4111-8111-111111111111',
    'Medina Courtyard Riad',
    'A peaceful traditional home in the heart of the medina with a private courtyard and rooftop terrace.',
    '8 Derb Sidi Bouloukate, Marrakech',
    120.00, 6, 'PUBLISHED', 'HOUSE', 3, 2.0, 35.00, 'USD',
    '14:00:00', '11:00:00', FALSE, 'MODERATE'
),
(
    '33333333-3333-4333-8333-333333333333',
    '11111111-1111-4111-8111-111111111111',
    'Modern City Studio',
    'A compact, comfortable studio close to restaurants, public transport, and the city center.',
    '44 Boulevard Zerktouni, Casablanca',
    62.50, 2, 'PUBLISHED', 'STUDIO', 1, 1.0, 15.00, 'USD',
    '15:00:00', '10:00:00', TRUE, 'STRICT'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO property_images (property_id, image_url, display_order)
VALUES
    ('21111111-1111-4111-8111-111111111111', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267', 0),
    ('21111111-1111-4111-8111-111111111111', 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85', 1),
    ('22222222-2222-4222-8222-222222222222', 'https://images.unsplash.com/photo-1564501049412-61c2a3083791', 0),
    ('22222222-2222-4222-8222-222222222222', 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c', 1),
    ('33333333-3333-4333-8333-333333333333', 'https://images.unsplash.com/photo-1524758631624-e2822e304c36', 0)
ON CONFLICT DO NOTHING;

INSERT INTO property_availability (property_id, available_from, available_to)
VALUES
    ('21111111-1111-4111-8111-111111111111', CURRENT_DATE + 2, CURRENT_DATE + 45),
    ('22222222-2222-4222-8222-222222222222', CURRENT_DATE + 7, CURRENT_DATE + 60),
    ('33333333-3333-4333-8333-333333333333', CURRENT_DATE + 1, CURRENT_DATE + 30)
ON CONFLICT DO NOTHING;

INSERT INTO property_amenities (property_id, amenity)
VALUES
    ('21111111-1111-4111-8111-111111111111', 'Wi-Fi'),
    ('21111111-1111-4111-8111-111111111111', 'Ocean view'),
    ('21111111-1111-4111-8111-111111111111', 'Kitchen'),
    ('21111111-1111-4111-8111-111111111111', 'Air conditioning'),
    ('22222222-2222-4222-8222-222222222222', 'Wi-Fi'),
    ('22222222-2222-4222-8222-222222222222', 'Rooftop terrace'),
    ('22222222-2222-4222-8222-222222222222', 'Courtyard'),
    ('22222222-2222-4222-8222-222222222222', 'Kitchen'),
    ('33333333-3333-4333-8333-333333333333', 'Wi-Fi'),
    ('33333333-3333-4333-8333-333333333333', 'Workspace'),
    ('33333333-3333-4333-8333-333333333333', 'Air conditioning')
ON CONFLICT DO NOTHING;
