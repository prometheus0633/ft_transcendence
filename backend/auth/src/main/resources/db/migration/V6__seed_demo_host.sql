INSERT INTO users (
    id, email, display_name, password_hash, role
)
VALUES (
    '11111111-1111-4111-8111-111111111111',
    'demo.host@rentright.test',
    'Demo Host',
    '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
    'OWNER'
)
ON CONFLICT (id) DO NOTHING;
