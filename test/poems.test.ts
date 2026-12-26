import assert from "node:assert/strict";
import { test } from "node:test";
import { nextPoemIndex, poems } from "../src/poems.ts";

const expected: { head: string; lines: string[] }[] = [
  {
    head: "《山居秋暝》 唐 · 王维",
    lines: [
      "空山新雨后，天气晚来秋。",
      "明月松间照，清泉石上流。",
      "竹喧归浣女，莲动下渔舟。",
      "随意春芳歇，王孙自可留。",
    ],
  },
  {
    head: "《静夜思》 唐 · 李白",
    lines: ["床前明月光，疑是地上霜。", "举头望明月，低头思故乡。"],
  },
  {
    head: "《鹿柴》 唐 · 王维",
    lines: ["空山不见人，但闻人语响。", "返景入深林，复照青苔上。"],
  },
  {
    head: "《江雪》 唐 · 柳宗元",
    lines: ["千山鸟飞绝，万径人踪灭。", "孤舟蓑笠翁，独钓寒江雪。"],
  },
  {
    head: "《登鹳雀楼》 唐 · 王之涣",
    lines: ["白日依山尽，黄河入海流。", "欲穷千里目，更上一层楼。"],
  },
];

test("内置 5 首诗，文字与需求一字不差", () => {
  assert.equal(poems.length, expected.length);
  poems.forEach((poem, i) => {
    assert.equal(`${poem.title} ${poem.author}`, expected[i].head);
    assert.deepEqual([...poem.lines], expected[i].lines);
  });
});

test("换一张永远不会连着出现同一首", () => {
  const samples = [0, 0.0001, 0.2, 0.25, 0.5, 0.75, 0.9, 0.9999];
  for (let current = 0; current < poems.length; current++) {
    for (const r of samples) {
      const next = nextPoemIndex(current, () => r);
      assert.notEqual(next, current);
      assert.ok(next >= 0 && next < poems.length);
    }
  }
});

test("随机值从 0 到接近 1 可以走到其余每一首", () => {
  for (let current = 0; current < poems.length; current++) {
    const reached = new Set<number>();
    for (let r = 0; r < 1; r += 0.01) {
      reached.add(nextPoemIndex(current, () => r));
    }
    assert.deepEqual(
      [...reached].sort(),
      poems.map((_, i) => i).filter((i) => i !== current),
    );
  }
});

test("默认随机源下多次换诗都不会重复上一首", () => {
  let current = 0;
  for (let i = 0; i < 200; i++) {
    const next = nextPoemIndex(current);
    assert.notEqual(next, current);
    current = next;
  }
});
