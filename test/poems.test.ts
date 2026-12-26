import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buttonLabels,
  headParts,
  languageFromTag,
  nextPoemIndex,
  poems,
  type Language,
  type Poem,
} from "../src/poems.ts";

function headText(poem: Poem, language: Language): string {
  return headParts(poem, language)
    .map((part) => part.text)
    .join("");
}

test("中文 5 首诗文字与 v0.2 一字不差", () => {
  const expected = [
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
  assert.equal(poems.zh.length, expected.length);
  poems.zh.forEach((poem, i) => {
    assert.equal(headText(poem, "zh"), expected[i].head);
    assert.deepEqual([...poem.lines], expected[i].lines);
  });
});

test("日文 5 首俳句没有标题，三行断行与作者一字不差", () => {
  const expected = [
    { author: "松尾芭蕉", lines: ["古池や", "蛙飛びこむ", "水の音"] },
    { author: "松尾芭蕉", lines: ["閑さや", "岩にしみ入る", "蝉の声"] },
    { author: "松尾芭蕉", lines: ["五月雨を", "あつめて早し", "最上川"] },
    { author: "与謝蕪村", lines: ["菜の花や", "月は東に", "日は西に"] },
    { author: "与謝蕪村", lines: ["春の海", "終日のたり", "のたりかな"] },
  ];
  assert.equal(poems.ja.length, expected.length);
  poems.ja.forEach((poem, i) => {
    assert.equal(poem.title, "");
    assert.equal(poem.author, expected[i].author);
    assert.equal(headText(poem, "ja"), `—— ${expected[i].author}`);
    assert.deepEqual([...poem.lines], expected[i].lines);
  });
});

test("英文 5 首诗标题、作者、分节空行与文字一字不差", () => {
  const expected = [
    {
      head: "Rain — Robert Louis Stevenson",
      lines: [
        "The rain is raining all around,",
        "It falls on field and tree,",
        "It rains on the umbrellas here,",
        "And on the ships at sea.",
      ],
    },
    {
      head: "Happy Thought — Robert Louis Stevenson",
      lines: [
        "The world is so full of a number of things,",
        "I'm sure we should all be as happy as kings.",
      ],
    },
    {
      head: "Who Has Seen the Wind? — Christina Rossetti",
      lines: [
        "Who has seen the wind?",
        "Neither I nor you:",
        "But when the leaves hang trembling,",
        "The wind is passing through.",
        "",
        "Who has seen the wind?",
        "Neither you nor I:",
        "But when the trees bow down their heads,",
        "The wind is passing by.",
      ],
    },
    {
      head: "The Eagle — Alfred, Lord Tennyson",
      lines: [
        "He clasps the crag with crooked hands;",
        "Close to the sun in lonely lands,",
        "Ring'd with the azure world, he stands.",
        "",
        "The wrinkled sea beneath him crawls;",
        "He watches from his mountain walls,",
        "And like a thunderbolt he falls.",
      ],
    },
    {
      head: "Auguries of Innocence (opening lines) — William Blake",
      lines: [
        "To see a world in a grain of sand",
        "And a heaven in a wild flower,",
        "Hold infinity in the palm of your hand",
        "And eternity in an hour.",
      ],
    },
  ];
  assert.equal(poems.en.length, expected.length);
  poems.en.forEach((poem, i) => {
    assert.equal(headText(poem, "en"), expected[i].head);
    assert.deepEqual([...poem.lines], expected[i].lines);
  });
});

test("按系统首选语言归类：中文简繁都算中文，日文算日文，其余算英文", () => {
  for (const tag of ["zh-Hans-CN", "zh-Hant-TW", "zh-Hans", "zh-Hant", "zh"]) {
    assert.equal(languageFromTag(tag), "zh", tag);
  }
  for (const tag of ["ja", "ja-JP"]) {
    assert.equal(languageFromTag(tag), "ja", tag);
  }
  for (const tag of ["en", "en-US", "fr", "fr-FR", "de", "ko", ""]) {
    assert.equal(languageFromTag(tag), "en", tag);
  }
});

test("按钮文字跟着语言走", () => {
  assert.equal(buttonLabels.zh, "换一张");
  assert.equal(buttonLabels.ja, "次の一句");
  assert.equal(buttonLabels.en, "Next");
});

test("换一张永远不会连着出现同一首", () => {
  const samples = [0, 0.0001, 0.2, 0.25, 0.5, 0.75, 0.9, 0.9999];
  for (const language of ["zh", "ja", "en"] as const) {
    const count = poems[language].length;
    assert.equal(count, 5);
    for (let current = 0; current < count; current++) {
      for (const r of samples) {
        const next = nextPoemIndex(current, count, () => r);
        assert.notEqual(next, current);
        assert.ok(next >= 0 && next < count);
      }
    }
  }
});

test("随机值从 0 到接近 1 可以走到其余每一首", () => {
  const count = poems.zh.length;
  for (let current = 0; current < count; current++) {
    const reached = new Set<number>();
    for (let r = 0; r < 1; r += 0.01) {
      reached.add(nextPoemIndex(current, count, () => r));
    }
    assert.deepEqual(
      [...reached].sort(),
      poems.zh.map((_, i) => i).filter((i) => i !== current),
    );
  }
});

test("默认随机源下多次换诗都不会重复上一首", () => {
  let current = 0;
  for (let i = 0; i < 200; i++) {
    const next = nextPoemIndex(current, poems.en.length);
    assert.notEqual(next, current);
    current = next;
  }
});
