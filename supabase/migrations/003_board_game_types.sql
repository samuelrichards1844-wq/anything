-- Insert board game types for Chess, WHOT, and Ludo
INSERT INTO public.game_types (id, name, description, icon, context, min_players, max_players, is_active, config_schema)
VALUES
  ('chess', 'Chess', 'Classic chess. 5-minute clocks.',                              'Crown',  'both', 2, 2, true, '{}'),
  ('whot',  'WHOT',  'The classic Naija card game. First to empty their hand wins.', 'Layers', 'both', 2, 4, true, '{}'),
  ('ludo',  'Ludo',  'Race all four tokens home. Sixes set you free.',               'Dices',  'both', 2, 4, true, '{}')
ON CONFLICT (id) DO UPDATE SET
  name         = EXCLUDED.name,
  description  = EXCLUDED.description,
  icon         = EXCLUDED.icon,
  context      = EXCLUDED.context,
  min_players  = EXCLUDED.min_players,
  max_players  = EXCLUDED.max_players,
  is_active    = EXCLUDED.is_active;
