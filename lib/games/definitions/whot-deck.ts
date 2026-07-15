export type Shape = "circle" | "triangle" | "cross" | "square" | "star";

export interface WhotCard {
  shape:  Shape | null; // null = whot card (20)
  number: number;
}

const DISTRIBUTION: Record<Shape, number[]> = {
  circle:   [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  triangle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  cross:    [1, 2, 3, 5, 7, 10, 11, 13, 14],
  square:   [1, 2, 3, 5, 7, 10, 11, 13, 14],
  star:     [1, 2, 3, 4, 5, 7, 8],
};

const WHOT_COUNT = 5;

export function buildDeck(): WhotCard[] {
  const deck: WhotCard[] = [];
  for (const [shape, numbers] of Object.entries(DISTRIBUTION) as [Shape, number[]][]) {
    for (const n of numbers) deck.push({ shape, number: n });
  }
  for (let i = 0; i < WHOT_COUNT; i++) deck.push({ shape: null, number: 20 });
  return deck;
}

// Seeded shuffle using xorshift32
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  const out = [...arr];
  let state = 0;
  for (let i = 0; i < seed.length; i++) {
    state = ((state << 5) - state + seed.charCodeAt(i)) | 0;
  }
  if (state === 0) state = 1;

  function next(): number {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }

  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function cardValue(c: WhotCard): number {
  return c.number;
}

export function canPlay(card: WhotCard, pile: WhotCard, calledShape: Shape | null): boolean {
  if (card.number === 20) return true;   // Whot 20 always playable
  const topShape = calledShape ?? pile.shape;
  return card.shape === topShape || card.number === pile.number;
}
