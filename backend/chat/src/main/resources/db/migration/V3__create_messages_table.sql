-- V3__create_messages_table.sql

CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL,
    sender_id UUID NOT NULL,       -- References users(id) in the Auth DB logically
    content TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Crucial index for loading chat history quickly
CREATE INDEX ix_messages_conversation_time ON messages(conversation_id, created_at);