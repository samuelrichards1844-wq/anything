import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// ── Dictionary helpers ────────────────────────────────────────

export async function isValidWord(word: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("dictionary_words")
    .select("word")
    .eq("word", word.toLowerCase())
    .single();
  return !!data;
}

export async function randomWordOfLength(len: number): Promise<string> {
  const { data, error } = await supabaseAdmin.rpc("random_word_of_length", {
    p_length: len,
  });
  if (error || !data) throw new Error(`Could not fetch random word of length ${len}`);
  return data as string;
}

// ── Scoring ──────────────────────────────────────────────────

export function scoreWord(len: number): number {
  if (len <= 2) return 0;
  const table: Record<number, number> = { 3: 100, 4: 400, 5: 800, 6: 1400, 7: 1800 };
  if (len <= 7) return table[len] ?? 100;
  return 1800 + (len - 7) * 400;
}

// ── Seeded PRNG ───────────────────────────────────────────────

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededRng(seed: string): () => number {
  return mulberry32(hashString(seed));
}

function seededShuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Boggle board ─────────────────────────────────────────────

export const BOGGLE_DICE_4x4: string[][] = [
  ["A","A","E","E","G","N"],
  ["A","B","B","J","O","O"],
  ["A","C","H","O","P","S"],
  ["A","F","F","K","R","S"],
  ["A","O","O","T","T","W"],
  ["C","I","M","O","T","U"],
  ["D","E","I","L","R","X"],
  ["D","E","L","R","V","Y"],
  ["D","I","S","T","T","Y"],
  ["E","E","G","H","N","W"],
  ["E","E","I","N","S","U"],
  ["E","H","R","T","V","W"],
  ["E","I","O","S","S","T"],
  ["E","L","R","T","T","Y"],
  ["H","I","M","N","QU","U"],
  ["H","L","N","N","R","Z"],
];

export function generateBoggleBoard(seed: string): string[] {
  const rng = seededRng(seed);
  const shuffledDice = seededShuffle([...BOGGLE_DICE_4x4], rng);
  return shuffledDice.map((die) => die[Math.floor(rng() * die.length)]);
}

export function validateGridPath(
  board: string[],
  path:  number[],
  word:  string
): boolean {
  if (path.length < 1) return false;
  const seen = new Set<number>();
  let built = "";

  for (let i = 0; i < path.length; i++) {
    const idx = path[i];
    if (idx < 0 || idx > 15 || seen.has(idx)) return false;

    if (i > 0) {
      const prev = path[i - 1];
      const pr = Math.floor(prev / 4), pc = prev % 4;
      const cr = Math.floor(idx  / 4), cc = idx  % 4;
      if (Math.abs(pr - cr) > 1 || Math.abs(pc - cc) > 1) return false;
    }

    seen.add(idx);
    built += board[idx];
  }

  return built.toUpperCase() === word.toUpperCase();
}

// ── Word Builder tiles ────────────────────────────────────────

export const DIGRAPH_TILES: string[] = [
  "TH","ER","IN","AN","RE","ND","ST","ES","EN","ED","OR","TI","AR","TE",
];

const LETTER_FREQ =
  "AAAAAAAAABBCCCDDDDEEEEEEEEEEEEFFFGGGGHHHHIIIIIIIIJKLLLLMMMNNNNNNNOOOOOOOOPPQRRRRRRSSSSSSTTTTTTTUUUUVVWWXYYZZ";

export function generateTileSet(seed: string): { tiles: string[] } {
  const rng = seededRng(seed);
  const singles: string[] = [];
  let vowelCount = 0;

  while (singles.length < 9) {
    const letter = LETTER_FREQ[Math.floor(rng() * LETTER_FREQ.length)];
    const isVowel = "AEIOU".includes(letter);
    const remaining = 9 - singles.length;
    const vowelsNeeded = 3 - vowelCount;
    if (!isVowel && remaining <= vowelsNeeded) continue;
    singles.push(letter);
    if (isVowel) vowelCount++;
  }

  const shuffledDigraphs = seededShuffle([...DIGRAPH_TILES], rng);
  return { tiles: [...singles, ...shuffledDigraphs.slice(0, 5)] };
}

export function canBuildWord(word: string, tiles: string[]): boolean {
  const upper = word.toUpperCase();
  function bt(pos: number, remaining: string[]): boolean {
    if (pos >= upper.length) return true;
    for (let i = 0; i < remaining.length; i++) {
      const tile = remaining[i];
      if (upper.startsWith(tile, pos)) {
        const next = [...remaining];
        next.splice(i, 1);
        if (bt(pos + tile.length, next)) return true;
      }
    }
    return false;
  }
  return bt(0, [...tiles]);
}

// ── Anagram helpers ───────────────────────────────────────────

export function usesOnlyAvailableLetters(word: string, letters: string[]): boolean {
  const pool: Record<string, number> = {};
  for (const l of letters) pool[l] = (pool[l] ?? 0) + 1;
  for (const c of word.toUpperCase()) {
    if (!pool[c]) return false;
    pool[c]--;
  }
  return true;
}

export function shuffleLetters(word: string, seed: string): string[] {
  const letters = word.toUpperCase().split("");
  return seededShuffle(letters, seededRng(seed + "-shuffle"));
}
