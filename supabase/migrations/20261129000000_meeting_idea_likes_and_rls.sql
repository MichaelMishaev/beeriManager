BEGIN;
CREATE TABLE IF NOT EXISTS public.meeting_idea_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id UUID NOT NULL REFERENCES public.meeting_ideas(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT meeting_idea_likes_unique_voter UNIQUE (idea_id, voter_key)
);
CREATE INDEX IF NOT EXISTS idx_meeting_idea_likes_voter ON public.meeting_idea_likes(voter_key);
ALTER TABLE public.meeting_ideas ADD COLUMN IF NOT EXISTS likes_count INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_meeting_ideas_likes ON public.meeting_ideas(meeting_id, likes_count DESC);

CREATE OR REPLACE FUNCTION public.update_meeting_idea_likes_count() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.meeting_ideas SET likes_count = likes_count + 1 WHERE id = NEW.idea_id; RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.meeting_ideas SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = OLD.idea_id; RETURN OLD;
  END IF;
  RETURN NULL;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trigger_update_meeting_idea_likes_count ON public.meeting_idea_likes;
CREATE TRIGGER trigger_update_meeting_idea_likes_count AFTER INSERT OR DELETE ON public.meeting_idea_likes
  FOR EACH ROW EXECUTE FUNCTION public.update_meeting_idea_likes_count();
DROP TRIGGER IF EXISTS update_meeting_idea_likes_updated_at ON public.meeting_idea_likes;
CREATE TRIGGER update_meeting_idea_likes_updated_at BEFORE UPDATE ON public.meeting_idea_likes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- D5: close direct anon writes. App code never reads these tables with the anon key (checked 2026-11-29).
ALTER TABLE public.meeting_idea_likes ENABLE ROW LEVEL SECURITY;  -- no policies on purpose
DROP POLICY IF EXISTS "Admins can update idea status" ON public.meeting_ideas;
-- defensive: drop any leftover policies from 019 so only the SELECT policies below remain
DROP POLICY IF EXISTS "Anyone can view open meetings" ON public.meetings;
DROP POLICY IF EXISTS "Admins can view all meetings" ON public.meetings;
DROP POLICY IF EXISTS "Admins can create meetings" ON public.meetings;
DROP POLICY IF EXISTS "Admins can update meetings" ON public.meetings;
DROP POLICY IF EXISTS "Admins can delete meetings" ON public.meetings;
DROP POLICY IF EXISTS "Anyone can view ideas for open meetings" ON public.meeting_ideas;
DROP POLICY IF EXISTS "Anyone can submit ideas to open meetings" ON public.meeting_ideas;
DROP POLICY IF EXISTS "Admins can view all ideas" ON public.meeting_ideas;
DROP POLICY IF EXISTS "Admins can delete ideas" ON public.meeting_ideas;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_ideas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can read meetings" ON public.meetings;
CREATE POLICY "Public can read meetings" ON public.meetings FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public can read meeting ideas" ON public.meeting_ideas;
CREATE POLICY "Public can read meeting ideas" ON public.meeting_ideas FOR SELECT USING (true);
COMMIT;
-- Rollback (manual, only with user OK): DROP TABLE public.meeting_idea_likes; ALTER TABLE public.meeting_ideas DROP COLUMN likes_count;
--   ALTER TABLE public.meetings DISABLE ROW LEVEL SECURITY; ALTER TABLE public.meeting_ideas DISABLE ROW LEVEL SECURITY;
