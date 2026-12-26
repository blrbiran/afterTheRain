import { nextPoemIndex } from "./poems.ts";

export interface PoemHistory {
  seen: readonly number[];
  position: number;
}

export function startHistory(first: number): PoemHistory {
  return { seen: [first], position: 0 };
}

export function currentPoem(history: PoemHistory): number {
  return history.seen[history.position];
}

/** 回到上一首看过的诗；已经在最早一首时不动。 */
export function goBack(history: PoemHistory): PoemHistory {
  if (history.position === 0) {
    return history;
  }
  return { seen: history.seen, position: history.position - 1 };
}

/** 先沿看过的顺序往前走；走到最新一首时再随机换新的一首。 */
export function goForward(
  history: PoemHistory,
  count: number,
  random: () => number = Math.random,
): PoemHistory {
  if (history.position < history.seen.length - 1) {
    return { seen: history.seen, position: history.position + 1 };
  }
  const next = nextPoemIndex(currentPoem(history), count, random);
  return { seen: [...history.seen, next], position: history.position + 1 };
}
