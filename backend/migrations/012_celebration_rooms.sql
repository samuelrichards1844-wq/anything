-- Ported from Samuel's supabase/migrations/006_celebration_rooms.sql for the Celeray backend:
-- Supabase roles map to celeray_authenticated / celeray_anon / celeray_service; realtime uses the change feed.

-- ================================================================
-- 006: a chat room for every celebration
-- When an admin creates a celebration (a collection that pays a member, such
-- as a wedding or a new baby), its own chat room is created in Community >
-- Rooms. The room is linked to the collection, and it is removed with it.
-- Run after 004.
-- ================================================================

ALTER TABLE public.community_channels
  ADD COLUMN IF NOT EXISTS collection_id uuid REFERENCES public.community_collections(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS community_channels_collection_uidx
  ON public.community_channels (collection_id) WHERE collection_id IS NOT NULL;

ALTER TABLE public.community_channels DROP CONSTRAINT IF EXISTS community_channels_type_check;
ALTER TABLE public.community_channels ADD CONSTRAINT community_channels_type_check
  CHECK (type IN ('text', 'birthday', 'announcement', 'games', 'celebration'));

CREATE OR REPLACE FUNCTION public.celebration_room_for(p_collection_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c community_collections%ROWTYPE; v_id uuid;
BEGIN
  SELECT * INTO c FROM community_collections WHERE id = p_collection_id;
  IF c.id IS NULL OR c.beneficiary_id IS NULL THEN RETURN NULL; END IF;   -- dues, levies, projects have no room
  SELECT id INTO v_id FROM community_channels WHERE collection_id = c.id;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  INSERT INTO community_channels (community_id, name, type, position, collection_id)
    VALUES (c.community_id, left(c.title, 80), 'celebration',
            coalesce((SELECT max(position) FROM community_channels WHERE community_id = c.community_id), 0) + 1,
            c.id)
    RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN others THEN
  -- Never block the celebration itself; it still works without its room.
  RAISE WARNING 'celebration room not created for %: %', p_collection_id, SQLERRM;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.celebration_room_for(uuid) FROM PUBLIC, celeray_anon, celeray_authenticated;

CREATE OR REPLACE FUNCTION public.trg_celebration_room()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.beneficiary_id IS NOT NULL THEN PERFORM celebration_room_for(NEW.id); END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trg_celebration_room() FROM PUBLIC, celeray_anon, celeray_authenticated;

DROP TRIGGER IF EXISTS trg_celebration_room ON public.community_collections;
CREATE TRIGGER trg_celebration_room AFTER INSERT ON public.community_collections
  FOR EACH ROW EXECUTE FUNCTION public.trg_celebration_room();

-- Celebrations created before this migration get their room now.
SELECT public.celebration_room_for(id) FROM public.community_collections
 WHERE beneficiary_id IS NOT NULL AND status = 'open';
