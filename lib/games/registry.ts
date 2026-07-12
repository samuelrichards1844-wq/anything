import { GameDefinition } from "./types";

const registry = new Map<string, GameDefinition<unknown>>();

export function registerGame<TState>(def: GameDefinition<TState>): void {
  registry.set(def.id, def as GameDefinition<unknown>);
}

export function getGame(id: string): GameDefinition<unknown> | undefined {
  return registry.get(id);
}
