import type { Poem } from "./poems/types.ts";

const DRAW_SIZE = 5;

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function groupKey(poems: readonly Poem[]): string {
  return poems
    .map((poem) => poem.id)
    .sort()
    .join("|");
}

function pickOnce(
  pool: readonly Poem[],
  size: number,
  prevFirstId: string | null,
  random: () => number,
): Poem[] {
  const shuffled = shuffle(pool, random);
  let firstIndex = 0;
  if (prevFirstId !== null) {
    const index = shuffled.findIndex((poem) => poem.id !== prevFirstId);
    if (index >= 0) {
      firstIndex = index;
    }
  }
  const first = shuffled[firstIndex];
  const picked = [first];
  const usedScenes = new Set([first.scene]);
  const rest = shuffled.filter((_, index) => index !== firstIndex);
  const leftovers: Poem[] = [];

  for (const poem of rest) {
    if (picked.length < size && !usedScenes.has(poem.scene)) {
      picked.push(poem);
      usedScenes.add(poem.scene);
    } else {
      leftovers.push(poem);
    }
  }
  for (const poem of leftovers) {
    if (picked.length >= size) {
      break;
    }
    picked.push(poem);
  }
  return picked;
}

function fixGroup(
  pool: readonly Poem[],
  candidate: Poem[],
  previous: readonly Poem[],
  size: number,
): Poem[] {
  const prevIds = new Set(previous.map((poem) => poem.id));
  const prevFirstId = previous[0]?.id ?? null;
  const result = [...candidate];

  if (result[0] && result[0].id === prevFirstId) {
    const index = result.findIndex((poem) => poem.id !== prevFirstId);
    if (index > 0) {
      [result[0], result[index]] = [result[index], result[0]];
    }
  }
  if (pool.length <= size || groupKey(result) !== groupKey(previous)) {
    return result;
  }

  const outside = pool.filter((poem) => !prevIds.has(poem.id));
  if (outside.length === 0) {
    return result;
  }
  const usedScenes = new Set(result.map((poem) => poem.scene));
  const replacement =
    outside.find((poem) => !usedScenes.has(poem.scene)) ?? outside[0];
  result[result.length - 1] = replacement;
  return result;
}

/**
 * 从全部诗里随机抽 5 首不重复的诗。
 * 规则：第一首不同于上一次第一首；整组不同于上一次整组（诗池多于 5 首时）；
 * 尽量让 5 首的 scene 各不相同（诗池里有 ≥5 种 scene 时保证各不相同）。
 */
export function drawFive(
  pool: readonly Poem[],
  previous: readonly Poem[] | null = null,
  random: () => number = Math.random,
): Poem[] {
  const size = Math.min(DRAW_SIZE, pool.length);
  if (size === 0) {
    return [];
  }
  const prevFirstId =
    previous && previous.length > 0 ? previous[0].id : null;
  const prevKey =
    previous && previous.length > 0 ? groupKey(previous) : null;
  const mustDiffer = prevKey !== null && pool.length > size;

  let candidate: Poem[] = [];
  for (let attempt = 0; attempt < 60; attempt++) {
    candidate = pickOnce(pool, size, prevFirstId, random);
    if (!mustDiffer || groupKey(candidate) !== prevKey) {
      return candidate;
    }
  }
  return fixGroup(pool, candidate, previous ?? [], size);
}

/** 在这 5 首里循环往后；第 5 首之后回第 1 首。 */
export function cycleNext(index: number, count: number): number {
  if (count <= 0) {
    return 0;
  }
  return (index + 1) % count;
}

/** 在这 5 首里循环往前；第 1 首之前是第 5 首。 */
export function cyclePrev(index: number, count: number): number {
  if (count <= 0) {
    return 0;
  }
  return (index - 1 + count) % count;
}

/** 切换是否显示历史背景；没有 background 的诗始终显示诗句。 */
export function toggleBackground(showing: boolean, poem: Poem): boolean {
  if (!poem.background) {
    return false;
  }
  return !showing;
}

/** 卡片内容区的背景显示方式。 */
export type BackgroundMode = "verses" | "replace" | "below";

/**
 * 依菜单默认值与当前临时开关决定显示方式：
 * - "verses"：只显示诗句
 * - "replace"：默认关闭时临时展开，背景替换诗句（v0.4 行为）
 * - "below"：默认开启时，诗句保持可见，背景说明放在诗句下方
 */
export function backgroundMode(
  poem: Poem,
  defaultOn: boolean,
  showing: boolean,
): BackgroundMode {
  if (!poem.background || !showing) {
    return "verses";
  }
  return defaultOn ? "below" : "replace";
}

