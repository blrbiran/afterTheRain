import assert from "node:assert/strict";
import { test } from "node:test";
import { enPoems } from "../src/poems/en.ts";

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

function contentLines(lines: string[]): string[] {
  return lines.filter((line) => line !== "");
}

test("英文诗至少 50 首，id 唯一且以 en- 开头", () => {
  assert.ok(enPoems.length >= 50, `only ${enPoems.length} poems`);
  const ids = new Set<string>();
  for (const poem of enPoems) {
    assert.match(poem.id, /^en-/);
    assert.ok(!ids.has(poem.id), `duplicate id ${poem.id}`);
    ids.add(poem.id);
  }
});

test("英文诗必填字段齐全，refs 非空且为网址", () => {
  for (const poem of enPoems) {
    assert.ok(poem.title.trim().length > 0, `${poem.id} title`);
    assert.ok(poem.author.length > 0, poem.id);
    assert.ok(poem.lines.length > 0, poem.id);
    for (const line of poem.lines) {
      assert.equal(line, line.trim(), `${poem.id} whitespace`);
      assert.ok(line.length > 0 || line === "", poem.id);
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

test("英文诗内容行不超过 12 行", () => {
  for (const poem of enPoems) {
    const count = contentLines(poem.lines).length;
    assert.ok(count >= 1 && count <= 12, `${poem.id} has ${count} lines`);
  }
});

test("英文诗 10 个 scene 各至少 2 首", () => {
  for (const scene of SCENES) {
    const count = enPoems.filter((poem) => poem.scene === scene).length;
    assert.ok(count >= 2, `${scene} only ${count}`);
  }
});

test("英文诗同一作者不超过 6 首", () => {
  const counts = new Map<string, number>();
  for (const poem of enPoems) {
    counts.set(poem.author, (counts.get(poem.author) ?? 0) + 1);
  }
  for (const [author, count] of counts) {
    assert.ok(count <= 6, `${author} has ${count}`);
  }
});

test("英文诗保留 v0.3 现有 5 首原文、标题与作者", () => {
  const expected = [
    {
      title: "Rain",
      author: "Robert Louis Stevenson",
      lines: [
        "The rain is raining all around,",
        "It falls on field and tree,",
        "It rains on the umbrellas here,",
        "And on the ships at sea.",
      ],
    },
    {
      title: "Happy Thought",
      author: "Robert Louis Stevenson",
      lines: [
        "The world is so full of a number of things,",
        "I'm sure we should all be as happy as kings.",
      ],
    },
    {
      title: "Who Has Seen the Wind?",
      author: "Christina Rossetti",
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
      title: "The Eagle",
      author: "Alfred, Lord Tennyson",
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
      title: "Auguries of Innocence (opening lines)",
      author: "William Blake",
      lines: [
        "To see a world in a grain of sand",
        "And a heaven in a wild flower,",
        "Hold infinity in the palm of your hand",
        "And eternity in an hour.",
      ],
    },
  ];
  for (const exp of expected) {
    const found = enPoems.find(
      (poem) => poem.title === exp.title && poem.author === exp.author,
    );
    assert.ok(found, `missing ${exp.title}`);
    assert.deepEqual(found.lines, exp.lines);
  }
});

test("英文诗 background 数量与内容合格", () => {
  const withBackground = enPoems.filter((poem) => poem.background);
  assert.ok(withBackground.length >= 25, `only ${withBackground.length} with background`);
  for (const poem of enPoems) {
    if (poem.background === undefined) {
      continue;
    }
    assert.ok(poem.background.trim().length > 0, poem.id);
    assert.ok(
      !/维基百科|维基文库|Wikipedia|该页注明|将其列为|该列|代表作之一|的代表作/i.test(
        poem.background,
      ),
      `${poem.id} background contains forbidden filler`,
    );
    const sentences = poem.background.match(/[.!?](?=\s|$)/g) ?? [];
    assert.ok(
      sentences.length >= 1 && sentences.length <= 3,
      `${poem.id} background has ${sentences.length} sentences`,
    );
  }
});

test("英文诗 refs 为可读 http(s) 页面，不含 JSON/raw/api 数据文件", () => {
  for (const poem of enPoems) {
    assert.ok(poem.refs.length >= 1, `${poem.id} refs`);
    for (const ref of poem.refs) {
      assert.match(ref, /^https?:\/\//, `${poem.id} ref ${ref}`);
      assert.ok(
        !/(\/raw(\/|\?|$)|raw\.githubusercontent|\/api(\/|\?|$)|\.json($|\?)|github\.com)/i.test(
          ref,
        ),
        `${poem.id} ref is a raw/data URL: ${ref}`,
      );
    }
  }
});

test("英文诗 year 不含中文或日文字符", () => {
  for (const poem of enPoems) {
    if (poem.year === undefined) {
      continue;
    }
    assert.ok(
      !/[\u3000-\u9fff\uff00-\uffef]/.test(poem.year),
      `${poem.id} year has CJK characters: ${poem.year}`,
    );
    assert.match(poem.year, /^(c\. )?\d{4}$/, `${poem.id} year format: ${poem.year}`);
  }
});
