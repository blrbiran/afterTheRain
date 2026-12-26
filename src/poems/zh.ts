import type { Poem } from "./types.ts";

export const zhPoems: Poem[] = [
  {
    id: "zh-wangwei-shanju-qiuming",
    title: "山居秋暝",
    author: "王维",
    dynasty: "唐",
    lines: [
      "空山新雨后，天气晚来秋。",
      "明月松间照，清泉石上流。",
      "竹喧归浣女，莲动下渔舟。",
      "随意春芳歇，王孙自可留。",
    ],
    scene: "autumn",
    refs: ["https://zh.wikisource.org/wiki/山居秋暝"],
  },
  {
    id: "zh-libai-jingyesi",
    title: "静夜思",
    author: "李白",
    dynasty: "唐",
    lines: ["床前明月光，疑是地上霜。", "举头望明月，低头思故乡。"],
    scene: "moon",
    refs: ["https://zh.wikisource.org/wiki/靜夜思"],
  },
  {
    id: "zh-wangwei-luzhai",
    title: "鹿柴",
    author: "王维",
    dynasty: "唐",
    lines: ["空山不见人，但闻人语响。", "返景入深林，复照青苔上。"],
    scene: "mountain",
    refs: ["https://zh.wikisource.org/wiki/鹿柴"],
  },
  {
    id: "zh-liuzongyuan-jiangxue",
    title: "江雪",
    author: "柳宗元",
    dynasty: "唐",
    lines: ["千山鸟飞绝，万径人踪灭。", "孤舟蓑笠翁，独钓寒江雪。"],
    scene: "snow",
    refs: ["https://zh.wikisource.org/wiki/江雪"],
  },
  {
    id: "zh-wangzhihuan-deng-guanque-lou",
    title: "登鹳雀楼",
    author: "王之涣",
    dynasty: "唐",
    lines: ["白日依山尽，黄河入海流。", "欲穷千里目，更上一层楼。"],
    scene: "sunset",
    refs: ["https://zh.wikisource.org/wiki/登鸛雀樓"],
  },
];
