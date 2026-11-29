BEGIN;
ALTER TABLE public.meeting_ideas ADD COLUMN IF NOT EXISTS response_text TEXT NULL;
ALTER TABLE public.meeting_ideas ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ NULL;
ALTER TABLE public.meeting_ideas DROP CONSTRAINT IF EXISTS meeting_ideas_response_text_len;
ALTER TABLE public.meeting_ideas ADD CONSTRAINT meeting_ideas_response_text_len
  CHECK (response_text IS NULL OR char_length(response_text) BETWEEN 1 AND 500);
COMMIT;
