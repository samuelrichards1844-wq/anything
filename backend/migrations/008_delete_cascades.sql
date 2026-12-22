-- Celeray 1 tables that blocked deleting an account (delete-account route, tests).
ALTER TABLE birthday_contributions
  DROP CONSTRAINT birthday_contributions_contributor_id_fkey,
  ADD CONSTRAINT birthday_contributions_contributor_id_fkey FOREIGN KEY (contributor_id) REFERENCES profiles(id) ON DELETE CASCADE,
  DROP CONSTRAINT birthday_contributions_recipient_id_fkey,
  ADD CONSTRAINT birthday_contributions_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE game_challenges
  DROP CONSTRAINT game_challenges_creator_id_fkey,
  ADD CONSTRAINT game_challenges_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE game_challenge_players
  DROP CONSTRAINT game_challenge_players_user_id_fkey,
  ADD CONSTRAINT game_challenge_players_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
