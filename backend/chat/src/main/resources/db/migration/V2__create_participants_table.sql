-- V2__create_participants_table.sql

CREATE TABLE conversation_participants (
    conversation_id UUID NOT NULL, -- References conversations(id) logically, not physically
    user_id UUID NOT NULL,         -- References users(id) in the Auth DB logically
    PRIMARY KEY (conversation_id, user_id)
);

-- Index to quickly find all chats for a specific user
CREATE INDEX ix_participants_user ON conversation_participants(user_id);