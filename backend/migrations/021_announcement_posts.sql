-- Announcements (screen 34): a Posts feed next to the announcements chat. Admins and moderators post
-- (optionally an event people can attend, optionally pinned); every member can comment. Each post
-- counts who has seen it, who will attend and how many comments it has.

CREATE TABLE IF NOT EXISTS announcement_posts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  author_id     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  title         text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  body          text NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  is_event      boolean NOT NULL DEFAULT false,
  event_at      timestamptz,
  pinned        boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  edited_at     timestamptz
);
CREATE INDEX IF NOT EXISTS announcement_posts_feed_idx ON announcement_posts (community_id, pinned DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS announcement_views (
  post_id  uuid NOT NULL REFERENCES announcement_posts(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seen_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS announcement_rsvps (
  post_id    uuid NOT NULL REFERENCES announcement_posts(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS announcement_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    uuid NOT NULL REFERENCES announcement_posts(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS announcement_comments_post_idx ON announcement_comments (post_id, created_at);

-- Everything goes through the functions below; members read through announcement_feed().
ALTER TABLE announcement_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcement_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcement_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcement_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON announcement_posts, announcement_views, announcement_rsvps, announcement_comments FROM celeray_authenticated, celeray_anon;

-- Admin (the community's mod_id) or moderator (owner/admin/moderator role, or is_mod) of a community.
CREATE OR REPLACE FUNCTION community_staff_role(p_user uuid, p_community uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM sub_communities WHERE id = p_community AND mod_id = p_user) THEN 'admin'
    WHEN EXISTS (SELECT 1 FROM community_members WHERE community_id = p_community AND user_id = p_user
                   AND role IN ('owner', 'admin')) THEN 'admin'
    WHEN EXISTS (SELECT 1 FROM community_members WHERE community_id = p_community AND user_id = p_user
                   AND (is_mod OR role = 'moderator')) THEN 'moderator'
  END
$$;

CREATE OR REPLACE FUNCTION announcement_member_check(p_post uuid) RETURNS announcement_posts
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE p announcement_posts%ROWTYPE;
BEGIN
  SELECT * INTO p FROM announcement_posts WHERE id = p_post;
  IF NOT FOUND OR p.community_id IS DISTINCT FROM my_community_id() THEN RETURN NULL; END IF;
  RETURN p;
END $$;

CREATE OR REPLACE FUNCTION announcement_feed(p_limit int DEFAULT 30) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id();
BEGIN
  IF v_comm IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Join a community first'); END IF;
  RETURN jsonb_build_object(
    'success', true,
    'can_post', community_staff_role(v_me, v_comm) IS NOT NULL,
    'posts', coalesce((
      SELECT jsonb_agg(x ORDER BY (x->>'pinned')::boolean DESC, x->>'created_at' DESC) FROM (
        SELECT jsonb_build_object(
          'id', p.id, 'title', p.title, 'body', p.body, 'is_event', p.is_event, 'event_at', p.event_at,
          'pinned', p.pinned, 'created_at', p.created_at, 'edited_at', p.edited_at,
          'author', jsonb_build_object('id', a.id, 'username', a.username, 'full_name', a.full_name, 'avatar_url', a.avatar_url,
                                       'staff', community_staff_role(a.id, p.community_id)),
          'mine', p.author_id = v_me,
          'seen', (SELECT count(*) FROM announcement_views v WHERE v.post_id = p.id),
          'attending', (SELECT count(*) FROM announcement_rsvps r WHERE r.post_id = p.id),
          'i_attend', EXISTS (SELECT 1 FROM announcement_rsvps r WHERE r.post_id = p.id AND r.user_id = v_me),
          'comment_count', (SELECT count(*) FROM announcement_comments c WHERE c.post_id = p.id),
          'comments', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'created_at', c.created_at,
                                  'user_id', c.user_id, 'username', u.username, 'full_name', u.full_name, 'avatar_url', u.avatar_url)
                                  ORDER BY c.created_at)
                                FROM (SELECT * FROM announcement_comments WHERE post_id = p.id ORDER BY created_at DESC LIMIT 3) c
                                JOIN profiles u ON u.id = c.user_id), '[]'::jsonb)
        ) AS x
          FROM announcement_posts p LEFT JOIN profiles a ON a.id = p.author_id
         WHERE p.community_id = v_comm
         ORDER BY p.pinned DESC, p.created_at DESC
         LIMIT greatest(1, least(coalesce(p_limit, 30), 100))
      ) feed), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION announcement_comments_for(p_post uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM require_user();
  IF announcement_member_check(p_post) IS NULL THEN RETURN money_error('Post not found'); END IF;
  RETURN jsonb_build_object('success', true, 'comments', coalesce((
    SELECT jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'created_at', c.created_at,
             'user_id', c.user_id, 'username', u.username, 'full_name', u.full_name, 'avatar_url', u.avatar_url) ORDER BY c.created_at)
      FROM announcement_comments c JOIN profiles u ON u.id = c.user_id WHERE c.post_id = p_post), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION announcement_post(p_title text, p_body text, p_is_event boolean DEFAULT false,
  p_event_at timestamptz DEFAULT NULL, p_pinned boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid; v_name text; v_who text; m record;
BEGIN
  IF v_comm IS NULL OR community_staff_role(v_me, v_comm) IS NULL THEN
    RETURN money_error('Only admins and moderators can post announcements');
  END IF;
  IF nullif(btrim(coalesce(p_title, '')), '') IS NULL THEN RETURN money_error('Add a title'); END IF;
  IF p_pinned THEN UPDATE announcement_posts SET pinned = false WHERE community_id = v_comm AND pinned; END IF;
  INSERT INTO announcement_posts (community_id, author_id, title, body, is_event, event_at, pinned)
    VALUES (v_comm, v_me, left(btrim(p_title), 120), left(coalesce(p_body, ''), 2000), coalesce(p_is_event, false),
            CASE WHEN p_is_event THEN p_event_at END, coalesce(p_pinned, false))
    RETURNING id INTO v_id;
  SELECT name INTO v_name FROM sub_communities WHERE id = v_comm;
  SELECT '@' || coalesce(username, full_name, 'admin') INTO v_who FROM profiles WHERE id = v_me;
  FOR m IN SELECT user_id FROM community_members WHERE community_id = v_comm AND user_id <> v_me LOOP
    PERFORM notify(m.user_id, coalesce(v_name, 'Your community') || ': ' || left(btrim(p_title), 80),
                   v_who || CASE WHEN p_is_event THEN ' posted an event' ELSE ' posted an announcement' END,
                   'community', '/community/announcements');
  END LOOP;
  RETURN jsonb_build_object('success', true, 'post_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION announcement_manage(p_post uuid, p_action text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p announcement_posts%ROWTYPE;
BEGIN
  p := announcement_member_check(p_post);
  IF p.id IS NULL THEN RETURN money_error('Post not found'); END IF;
  IF community_staff_role(v_me, p.community_id) IS NULL THEN RETURN money_error('Only admins and moderators can do that'); END IF;
  IF p_action = 'pin' THEN
    UPDATE announcement_posts SET pinned = false WHERE community_id = p.community_id AND pinned;
    UPDATE announcement_posts SET pinned = true WHERE id = p.id;
  ELSIF p_action = 'unpin' THEN
    UPDATE announcement_posts SET pinned = false WHERE id = p.id;
  ELSIF p_action = 'delete' THEN
    DELETE FROM announcement_posts WHERE id = p.id;
  ELSE
    RETURN money_error('Unknown action');
  END IF;
  RETURN jsonb_build_object('success', true);
END $$;

-- Marks posts as seen by the caller (the feed calls it for what's on screen).
CREATE OR REPLACE FUNCTION announcement_seen(p_posts uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user();
BEGIN
  INSERT INTO announcement_views (post_id, user_id)
    SELECT p.id, v_me FROM announcement_posts p WHERE p.id = ANY(p_posts) AND p.community_id = my_community_id()
    ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION announcement_attend(p_post uuid, p_going boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p announcement_posts%ROWTYPE;
BEGIN
  p := announcement_member_check(p_post);
  IF p.id IS NULL THEN RETURN money_error('Post not found'); END IF;
  IF NOT p.is_event THEN RETURN money_error('This post isn''t an event'); END IF;
  IF p_going THEN INSERT INTO announcement_rsvps (post_id, user_id) VALUES (p.id, v_me) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM announcement_rsvps WHERE post_id = p.id AND user_id = v_me; END IF;
  RETURN jsonb_build_object('success', true, 'attending', (SELECT count(*) FROM announcement_rsvps WHERE post_id = p.id));
END $$;

CREATE OR REPLACE FUNCTION announcement_comment(p_post uuid, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p announcement_posts%ROWTYPE; v_id uuid; v_who text;
BEGIN
  p := announcement_member_check(p_post);
  IF p.id IS NULL THEN RETURN money_error('Post not found'); END IF;
  IF nullif(btrim(coalesce(p_body, '')), '') IS NULL THEN RETURN money_error('Write a comment'); END IF;
  INSERT INTO announcement_comments (post_id, user_id, body) VALUES (p.id, v_me, left(btrim(p_body), 500)) RETURNING id INTO v_id;
  IF p.author_id IS NOT NULL AND p.author_id <> v_me THEN
    SELECT '@' || coalesce(username, full_name, 'member') INTO v_who FROM profiles WHERE id = v_me;
    PERFORM notify(p.author_id, v_who || ' commented on "' || left(p.title, 60) || '"', left(btrim(p_body), 140),
                   'community', '/community/announcements');
  END IF;
  RETURN jsonb_build_object('success', true, 'comment_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION announcement_comment_delete(p_comment uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); c announcement_comments%ROWTYPE; p announcement_posts%ROWTYPE;
BEGIN
  SELECT * INTO c FROM announcement_comments WHERE id = p_comment;
  IF NOT FOUND THEN RETURN money_error('Comment not found'); END IF;
  p := announcement_member_check(c.post_id);
  IF p.id IS NULL THEN RETURN money_error('Comment not found'); END IF;
  IF c.user_id <> v_me AND community_staff_role(v_me, p.community_id) IS NULL THEN RETURN money_error('You can only remove your own comments'); END IF;
  DELETE FROM announcement_comments WHERE id = c.id;
  RETURN jsonb_build_object('success', true);
END $$;

-- Live updates on the Posts screen.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['announcement_posts', 'announcement_comments'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_change_feed', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION log_change(''id'')', t || '_change_feed', t);
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION community_staff_role(uuid, uuid), announcement_member_check(uuid), announcement_feed(int),
  announcement_comments_for(uuid), announcement_post(text, text, boolean, timestamptz, boolean), announcement_manage(uuid, text),
  announcement_seen(uuid[]), announcement_attend(uuid, boolean), announcement_comment(uuid, text), announcement_comment_delete(uuid)
  FROM PUBLIC, celeray_anon;
REVOKE ALL ON FUNCTION announcement_member_check(uuid) FROM celeray_authenticated;
GRANT EXECUTE ON FUNCTION community_staff_role(uuid, uuid), announcement_feed(int), announcement_comments_for(uuid),
  announcement_post(text, text, boolean, timestamptz, boolean), announcement_manage(uuid, text), announcement_seen(uuid[]),
  announcement_attend(uuid, boolean), announcement_comment(uuid, text), announcement_comment_delete(uuid)
  TO celeray_authenticated;

-- Members read their community's posts and comments directly too, so live updates reach them.
GRANT SELECT ON announcement_posts, announcement_comments TO celeray_authenticated;
DROP POLICY IF EXISTS community_read ON announcement_posts;
CREATE POLICY community_read ON announcement_posts FOR SELECT TO celeray_authenticated
  USING (community_id = my_community_id());
DROP POLICY IF EXISTS community_read ON announcement_comments;
CREATE POLICY community_read ON announcement_comments FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM announcement_posts p WHERE p.id = post_id AND p.community_id = my_community_id()));
