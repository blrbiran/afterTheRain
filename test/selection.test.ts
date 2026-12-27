import assert from "node:assert/strict";
import { test } from "node:test";
import type { Poem, Scene } from "../src/poems/types.ts";
import {
  backgroundLabels,
  buttonLabels,
  languageFromTag,
  poemsByLanguage,
} from "../src/poems/index.ts";
import {
  backgroundMode,
  cycleNext,
  cyclePrev,
  drawFive,
  toggleBackground,
} from "../src/selection.ts";

function makePoem(id: string, scene: Scene): Poem {
  return {
    id,
    title: id,
    author: "测试",
    lines: ["一句"],
    scene,
    refs: ["https://example.org"],
  };
}

const SCENES: Scene[] = [
  "rain",
  "moon",
  "snow",
  "river",
  "sea",
  "mountain",
  "spring",
  "autumn",
  "sunset",
  "field",
];

function bigPool(): Poem[] {
  const pool: Poem[] = [];
  for (let i = 0; i < 50; i++) {
    pool.push(makePoem(`p-${i}`, SCENES[i % SCENES.length]));
  }
  return pool;
}

test("每次抽 5 首互不重复", () => {
  const pool = bigPool();
  for (let i = 0; i < 100; i++) {
    const draw = drawFive(pool);
    assert.equal(draw.length, 5);
    assert.equal(new Set(draw.map((p) => p.id)).size, 5);
  }
});

test("诗池里有 ≥5 种 scene 时，5 首的 scene 各不相同", () => {
  const pool = bigPool();
  for (let i = 0; i < 100; i++) {
    const draw = drawFive(pool);
    assert.equal(new Set(draw.map((p) => p.scene)).size, 5);
  }
  // 固定随机源也必须满足
  const fixed = drawFive(pool, null, () => 0);
  assert.equal(new Set(fixed.map((p) => p.scene)).size, 5);
});

test("scene 不足 5 种时尽量不重复，每种 scene 都用上", () => {
  const pool: Poem[] = [];
  for (let i = 0; i < 12; i++) {
    pool.push(makePoem(`p-${i}`, SCENES[i % 3]));
  }
  for (let i = 0; i < 30; i++) {
    const draw = drawFive(pool);
    assert.equal(draw.length, 5);
    assert.equal(new Set(draw.map((p) => p.id)).size, 5);
    assert.deepEqual(
      [...new Set(draw.map((p) => p.scene))].sort(),
      [SCENES[0], SCENES[1], SCENES[2]].sort(),
    );
  }
});

test("下一次的第一首不与上一次第一首相同，整组也不与上一次相同", () => {
  const pool = bigPool();
  let previous: Poem[] | null = null;
  for (let i = 0; i < 200; i++) {
    const draw = drawFive(pool, previous);
    if (previous) {
      assert.notEqual(draw[0].id, previous[0].id);
      const key = (ps: readonly Poem[]) =>
        ps
          .map((p) => p.id)
          .sort()
          .join("|");
      assert.notEqual(key(draw), key(previous));
    }
    previous = draw;
  }
});

test("固定随机源下（走兜底分支）仍满足首、整组不同", () => {
  const pool = bigPool().slice(0, 6);
  let previous: Poem[] | null = null;
  for (let i = 0; i < 20; i++) {
    const draw = drawFive(pool, previous, () => 0);
    assert.equal(draw.length, 5);
    assert.equal(new Set(draw.map((p) => p.id)).size, 5);
    if (previous) {
      assert.notEqual(draw[0].id, previous[0].id);
      const key = (ps: readonly Poem[]) =>
        ps
          .map((p) => p.id)
          .sort()
          .join("|");
      assert.notEqual(key(draw), key(previous));
    }
    previous = draw;
  }
});

test("诗池不足 5 首或为空时也能工作", () => {
  assert.deepEqual(drawFive([]), []);
  const three = [makePoem("a", "rain"), makePoem("b", "moon"), makePoem("c", "snow")];
  const first = drawFive(three);
  assert.equal(new Set(first.map((p) => p.id)).size, 3);
  assert.equal(first.length, 3);
  let previous = first;
  for (let i = 0; i < 5; i++) {
    const draw = drawFive(three, previous);
    assert.equal(new Set(draw.map((p) => p.id)).size, 3);
    assert.notEqual(draw[0].id, previous[0].id);
    previous = draw;
  }
  const one = [makePoem("only", "field")];
  assert.deepEqual(
    drawFive(one, one).map((p) => p.id),
    ["only"],
  );
});

test("右方向键／换一张在 5 首里循环往后，左方向键循环往前", () => {
  assert.equal(cycleNext(0, 5), 1);
  assert.equal(cycleNext(3, 5), 4);
  assert.equal(cycleNext(4, 5), 0);
  assert.equal(cyclePrev(0, 5), 4);
  assert.equal(cyclePrev(1, 5), 0);
  assert.equal(cyclePrev(4, 5), 3);
  assert.equal(cycleNext(0, 0), 0);
  assert.equal(cyclePrev(0, 0), 0);
});

test("有 background 的诗可以切换显示背景，再切换回诗句；没有的不能切", () => {
  const withBg: Poem = {
    id: "x",
    title: "x",
    author: "a",
    lines: ["一句"],
    background: "背景说明",
    scene: "moon",
    refs: ["https://example.org"],
  };
  const withoutBg: Poem = { ...withBg, id: "y", background: undefined };
  assert.equal(toggleBackground(false, withBg), true);
  assert.equal(toggleBackground(true, withBg), false);
  assert.equal(toggleBackground(false, withoutBg), false);
  assert.equal(toggleBackground(true, withoutBg), false);
});

test("背景说明只是诗句的补充：诗句始终可见，背景只显示在诗句下方，不替换诗句", () => {
  const withBg: Poem = {
    id: "x",
    title: "x",
    author: "a",
    lines: ["一句"],
    background: "背景说明",
    scene: "moon",
    refs: ["https://example.org"],
  };
  const withoutBg: Poem = { ...withBg, id: "y", background: undefined };

  // 背景块显示与否只取决于当前诗的临时开关 showing
  assert.equal(backgroundMode(withBg, false), "verses");
  assert.equal(backgroundMode(withBg, true), "below");
  // 无背景的诗任何情况都只显示诗句
  assert.equal(backgroundMode(withoutBg, false), "verses");
  assert.equal(backgroundMode(withoutBg, true), "verses");

  // 临时开关：默认关时点开（诗句下方出现背景），再点收起；默认开时反之
  let showing = false;
  showing = toggleBackground(showing, withBg);
  assert.equal(showing, true);
  assert.equal(backgroundMode(withBg, showing), "below");
  showing = toggleBackground(showing, withBg);
  assert.equal(showing, false);
  assert.equal(backgroundMode(withBg, showing), "verses");

  // 每首诗进入时初始值取菜单默认值；翻诗/重新抽组/菜单变化重置为 defaultOn
  for (const defaultOn of [false, true]) {
    let showing2 = defaultOn;
    assert.equal(backgroundMode(withBg, showing2), defaultOn ? "below" : "verses");
    // 临时切换不改变菜单默认值，切到别的诗后恢复默认
    showing2 = toggleBackground(showing2, withBg);
    assert.equal(showing2, !defaultOn);
    showing2 = defaultOn; // 模拟 renderPoem 重置
    assert.equal(backgroundMode(withBg, showing2), defaultOn ? "below" : "verses");
    // 无背景的诗开关始终关
    assert.equal(toggleBackground(false, withoutBg), false);
    assert.equal(toggleBackground(true, withoutBg), false);
  }
});

test("按系统首选语言归类：中文所有 Locale 归中文，其余所有语言都归英文", () => {
  for (const tag of [
    "zh",
    "zh-Hans",
    "zh-Hans-CN",
    "zh-CN",
    "zh-Hant",
    "zh-Hant-TW",
    "zh-TW",
    "zh-HK",
    "zh-MO",
    "zh-SG",
    "ZH-hans-cn",
    " zh ",
  ]) {
    assert.equal(languageFromTag(tag), "zh", tag);
  }
  for (const tag of [
    "en",
    "en-US",
    "en-GB",
    "ja",
    "ja-JP",
    "fr",
    "fr-FR",
    "de-DE",
    "ko",
    "es-ES",
    "",
  ]) {
    assert.equal(languageFromTag(tag), "en", tag);
  }
});

test("按钮文字跟着语言走", () => {
  assert.equal(buttonLabels.zh, "换一张");
  assert.equal(buttonLabels.en, "Next");
  assert.equal(backgroundLabels.zh, "背景");
  assert.equal(backgroundLabels.en, "About");
});

test("只加载中文和英文两种语言，没有日文数据", () => {
  assert.deepEqual(Object.keys(poemsByLanguage).sort(), ["en", "zh"]);
  assert.deepEqual(Object.keys(buttonLabels).sort(), ["en", "zh"]);
  assert.deepEqual(Object.keys(backgroundLabels).sort(), ["en", "zh"]);
  assert.ok(poemsByLanguage.zh.length >= 50);
  assert.ok(poemsByLanguage.en.length >= 50);
  for (const poem of [...poemsByLanguage.zh, ...poemsByLanguage.en]) {
    assert.ok(!poem.id.startsWith("ja-"), poem.id);
  }
});

