import assert from "node:assert/strict";
import { test } from "node:test";
import { jaPoems } from "../src/poems/ja.ts";

const SCENES = [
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
] as const;

test("日文诗至少 50 首，id 唯一且以 ja- 开头", () => {
  assert.ok(jaPoems.length >= 50, `only ${jaPoems.length} poems`);
  const ids = new Set<string>();
  for (const poem of jaPoems) {
    assert.match(poem.id, /^ja-/);
    assert.ok(!ids.has(poem.id), `duplicate id ${poem.id}`);
    ids.add(poem.id);
  }
});

test("日文诗必填字段齐全，refs 非空且为网址", () => {
  for (const poem of jaPoems) {
    assert.equal(typeof poem.title, "string", poem.id);
    assert.ok(poem.author.length > 0, poem.id);
    assert.ok(poem.lines.length > 0, poem.id);
    for (const line of poem.lines) {
      assert.equal(typeof line, "string", poem.id);
      assert.ok(line.trim().length > 0, poem.id);
    }
    assert.ok(SCENES.includes(poem.scene), `${poem.id} scene ${poem.scene}`);
    assert.ok(poem.refs.length >= 1, `${poem.id} refs`);
    for (const ref of poem.refs) {
      assert.match(ref, /^https?:\/\//, `${poem.id} ref ${ref}`);
    }
    if (poem.source !== undefined) assert.ok(poem.source.trim().length > 0, poem.id);
    if (poem.year !== undefined) assert.ok(poem.year.trim().length > 0, poem.id);
    if (poem.background !== undefined) {
      assert.ok(poem.background.trim().length > 0, poem.id);
    }
  }
});

test("日文诗 10 个 scene 各至少 2 首", () => {
  for (const scene of SCENES) {
    const count = jaPoems.filter((poem) => poem.scene === scene).length;
    assert.ok(count >= 2, `${scene} only ${count}`);
  }
});

test("日文诗同一作者不超过 6 首", () => {
  const counts = new Map<string, number>();
  for (const poem of jaPoems) {
    counts.set(poem.author, (counts.get(poem.author) ?? 0) + 1);
  }
  for (const [author, count] of counts) {
    assert.ok(count <= 6, `${author} has ${count}`);
  }
});

test("日文诗保留 v0.3 现有 5 首俳句原文", () => {
  const expected: Array<[string, string[]]> = [
    ["松尾芭蕉", ["古池や", "蛙飛びこむ", "水の音"]],
    ["松尾芭蕉", ["閑さや", "岩にしみ入る", "蝉の声"]],
    ["松尾芭蕉", ["五月雨を", "あつめて早し", "最上川"]],
    ["与謝蕪村", ["菜の花や", "月は東に", "日は西に"]],
    ["与謝蕪村", ["春の海", "終日のたり", "のたりかな"]],
  ];
  for (const [author, lines] of expected) {
    const found = jaPoems.some(
      (poem) =>
        poem.author === author &&
        poem.lines.length === lines.length &&
        poem.lines.every((line, i) => line === lines[i]),
    );
    assert.ok(found, `missing ${author} ${lines.join("")}`);
  }
});

test("日文诗无题诗 title 留空", () => {
  for (const poem of jaPoems) {
    assert.equal(poem.title, "", poem.id);
  }
});
