// Game catalogue shared by the 2.0 lobby. Points only: games never move money.
export const GAME_TYPES = [
  { id: "whot", label: "WHOT", description: "Classic Naija card game. First to empty their hand wins.", needsCategory: false, players: [2, 4] },
  { id: "ludo", label: "Ludo", description: "Race all four tokens home. Sixes set you free.", needsCategory: false, players: [2, 4] },
  { id: "chess", label: "Chess", description: "Classic chess with 5-minute clocks.", needsCategory: false, players: [2, 2] },
  { id: "trivia_duel", label: "Trivia Duel", description: "Ten questions. First to finish wins.", needsCategory: true, players: [2, 8] },
  { id: "anagrams", label: "Anagrams", description: "Build words from 7 letters in 60 seconds.", needsCategory: false, players: [2, 8] },
  { id: "word_grid", label: "Word Grid", description: "Trace words on a 4×4 grid in 80 seconds.", needsCategory: false, players: [2, 8] },
  { id: "word_builder", label: "Word Builder", description: "Snap letter tiles into words in 90 seconds.", needsCategory: false, players: [2, 8] },
] as const;

export type GameTypeId = (typeof GAME_TYPES)[number]["id"];
export const TRIVIA_CATEGORIES = ["Naija Music", "Nollywood", "Football", "General Knowledge", "Proverbs & Culture"];
export const DEFAULT_DURATION: Partial<Record<GameTypeId, number>> = { anagrams: 60, word_grid: 80, word_builder: 90 };

export function gameLabel(id: string): string {
  return GAME_TYPES.find(g => g.id === id)?.label ?? "Game";
}
