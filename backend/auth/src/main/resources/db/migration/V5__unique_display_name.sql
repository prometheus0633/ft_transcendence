-- V5__unique_display_name.sql

CREATE UNIQUE INDEX IF NOT EXISTS ux_users_display_name_lower ON users(lower(display_name));

