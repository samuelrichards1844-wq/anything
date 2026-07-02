-- Expand the type check constraint on direct_messages to include all message
-- types used by the app (voice, image, document, poll, event were previously
-- missing, causing those inserts to be silently rejected).
ALTER TABLE direct_messages DROP CONSTRAINT direct_messages_type_check;
ALTER TABLE direct_messages ADD CONSTRAINT direct_messages_type_check
  CHECK (type = ANY (ARRAY['text','gift','system','voice','image','document','poll','event']));
