export interface Poem {
  title: string;
  author: string;
  lines: readonly string[];
}

export const poems: readonly Poem[] = [
  {
    title: "《山居秋暝》",
    author: "唐 · 王维",
    lines: [
      "空山新雨后，天气晚来秋。",
      "明月松间照，清泉石上流。",
      "竹喧归浣女，莲动下渔舟。",
      "随意春芳歇，王孙自可留。",
    ],
  },
  {
    title: "《静夜思》",
    author: "唐 · 李白",
    lines: [
      "床前明月光，疑是地上霜。",
      "举头望明月，低头思故乡。",
    ],
  },
  {
    title: "《鹿柴》",
    author: "唐 · 王维",
    lines: [
      "空山不见人，但闻人语响。",
      "返景入深林，复照青苔上。",
    ],
  },
  {
    title: "《江雪》",
    author: "唐 · 柳宗元",
    lines: [
      "千山鸟飞绝，万径人踪灭。",
      "孤舟蓑笠翁，独钓寒江雪。",
    ],
  },
  {
    title: "《登鹳雀楼》",
    author: "唐 · 王之涣",
    lines: [
      "白日依山尽，黄河入海流。",
      "欲穷千里目，更上一层楼。",
    ],
  },
];

/** 从当前首之外的四首里随机挑一首，返回新的下标。 */
export function nextPoemIndex(
  current: number,
  random: () => number = Math.random,
): number {
  const count = poems.length;
  const step = 1 + Math.floor(random() * (count - 1));
  return (current + step) % count;
}
