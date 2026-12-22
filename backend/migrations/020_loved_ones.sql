-- Saved birthdays (screen 17): loved ones outside Celeray (Mum, a sibling…) next to the members you
-- bookmarked, with a reminder before each day. Only the owner sees the list. birthday_reminders_run()
-- is called by the daily birthday cron and sends each reminder once a year.

CREATE TABLE IF NOT EXISTS loved_ones (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  relationship  text NOT NULL CHECK (relationship IN ('parent', 'sibling', 'partner', 'child', 'friend', 'other')),
  birth_month   smallint NOT NULL CHECK (birth_month BETWEEN 1 AND 12),
  birth_day     smallint NOT NULL CHECK (birth_day BETWEEN 1 AND 31),
  birth_year    smallint CHECK (birth_year BETWEEN 1900 AND 2100),
  remind_days   smallint NOT NULL DEFAULT 3 CHECK (remind_days IN (0, 1, 3, 7, 14)),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (make_date(2000, birth_month, birth_day) IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS loved_ones_user_idx ON loved_ones (user_id);
ALTER TABLE loved_ones ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON loved_ones TO celeray_authenticated;
DROP POLICY IF EXISTS own_rows ON loved_ones;
CREATE POLICY own_rows ON loved_ones FOR ALL TO celeray_authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- How saved members are reminded (screen 17 shows "reminder 3 days before" for them too).
ALTER TABLE saved_birthdays ADD COLUMN IF NOT EXISTS remind_days smallint NOT NULL DEFAULT 3 CHECK (remind_days IN (0, 1, 3, 7, 14));

-- Next occurrence of a month/day on or after p_from (29 February falls on 28 February in other years).
CREATE OR REPLACE FUNCTION next_birthday(p_month int, p_day int, p_from date) RETURNS date
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE y int := extract(year FROM p_from); d date;
BEGIN
  FOR i IN 0..1 LOOP
    BEGIN d := make_date(y + i, p_month, p_day);
    EXCEPTION WHEN datetime_field_overflow THEN d := make_date(y + i, p_month, 28); END;
    IF d >= p_from THEN RETURN d; END IF;
  END LOOP;
  RETURN d;
END $$;

CREATE TABLE IF NOT EXISTS birthday_reminders_sent (
  user_id   uuid NOT NULL,
  target    text NOT NULL,          -- 'loved:<id>' or 'member:<id>'
  for_date  date NOT NULL,
  kind      text NOT NULL,          -- 'before' or 'day'
  PRIMARY KEY (user_id, target, for_date, kind)
);
ALTER TABLE birthday_reminders_sent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON birthday_reminders_sent FROM celeray_authenticated, celeray_anon;

CREATE OR REPLACE FUNCTION birthday_reminders_run() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := lagos_today(); r record; v_sent int := 0; v_n int;
BEGIN
  FOR r IN
    SELECT lo.user_id, 'loved:' || lo.id AS target, lo.name AS who, lo.remind_days,
           next_birthday(lo.birth_month, lo.birth_day, v_today) AS bday,
           CASE WHEN lo.birth_year IS NOT NULL THEN extract(year FROM next_birthday(lo.birth_month, lo.birth_day, v_today))::int - lo.birth_year END AS turns,
           '/community/celebrations?view=saved' AS url
      FROM loved_ones lo
    UNION ALL
    SELECT sb.user_id, 'member:' || p.id, '@' || coalesce(p.username, p.full_name, 'member'), sb.remind_days,
           next_birthday(extract(month FROM p.date_of_birth)::int, extract(day FROM p.date_of_birth)::int, v_today),
           NULL, '/community/celebrations/' || p.id
      FROM saved_birthdays sb JOIN profiles p ON p.id = sb.saved_user_id
     WHERE p.date_of_birth IS NOT NULL AND p.deleted_at IS NULL
  LOOP
    IF r.bday = v_today THEN
      INSERT INTO birthday_reminders_sent VALUES (r.user_id, r.target, r.bday, 'day') ON CONFLICT DO NOTHING;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      IF v_n > 0 THEN
        PERFORM notify(r.user_id, 'It''s ' || r.who || '''s birthday today',
          CASE WHEN r.turns IS NOT NULL THEN 'They turn ' || r.turns || '. ' ELSE '' END || 'Send them some love.', 'birthday', r.url);
        v_sent := v_sent + 1;
      END IF;
    ELSIF r.remind_days > 0 AND r.bday - v_today = r.remind_days THEN
      INSERT INTO birthday_reminders_sent VALUES (r.user_id, r.target, r.bday, 'before') ON CONFLICT DO NOTHING;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      IF v_n > 0 THEN
        PERFORM notify(r.user_id, r.who || '''s birthday is ' ||
          CASE r.remind_days WHEN 1 THEN 'tomorrow' WHEN 7 THEN 'in a week' WHEN 14 THEN 'in two weeks' ELSE 'in ' || r.remind_days || ' days' END,
          to_char(r.bday, 'FMDay FMDD FMMonth') || CASE WHEN r.turns IS NOT NULL THEN ' · turning ' || r.turns ELSE '' END || '.', 'birthday', r.url);
        v_sent := v_sent + 1;
      END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('success', true, 'sent', v_sent);
END $$;
REVOKE ALL ON FUNCTION birthday_reminders_run() FROM PUBLIC, celeray_anon, celeray_authenticated;
GRANT EXECUTE ON FUNCTION birthday_reminders_run() TO celeray_service;
