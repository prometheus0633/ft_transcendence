CREATE TABLE IF NOT EXISTS chat_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    participant_one UUID NOT NULL,
    participant_two UUID NOT NULL,
    property_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_conversation_participants CHECK (participant_one <> participant_two)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_chat_conversation_participants
    ON chat_conversations (LEAST(participant_one, participant_two), GREATEST(participant_one, participant_two), property_id);

CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES chat_conversations (id) ON DELETE CASCADE,
    sender_id UUID NOT NULL,
    body VARCHAR(4000) NOT NULL,
    client_message_id VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_chat_message_body CHECK (length(trim(body)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_chat_message_client_id
    ON chat_messages (conversation_id, sender_id, client_message_id)
    WHERE client_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_chat_messages_conversation_created
    ON chat_messages (conversation_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_reads (
    conversation_id UUID NOT NULL REFERENCES chat_conversations (id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (conversation_id, user_id)
);
