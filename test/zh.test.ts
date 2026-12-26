import assert from "node:assert/strict";
import { test } from "node:test";
import { zhPoems } from "../src/poems/zh.ts";
import { poemsByLanguage } from "../src/poems/index.ts";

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

test("中文诗至少 50 首，且已接入 poemsByLanguage.zh", () => {
  assert.ok(zhPoems.length >= 50, `only ${zhPoems.length} poems`);
  assert.equal(poemsByLanguage.zh, zhPoems);
});

test("id 唯一且符合 zh- 规范，必填字段齐全", () => {
  const ids = new Set<string>();
  for (const poem of zhPoems) {
    assert.match(poem.id, /^zh-[a-z0-9-]+$/, poem.id);
    assert.ok(!ids.has(poem.id), `duplicate id ${poem.id}`);
    ids.add(poem.id);
    assert.equal(typeof poem.title, "string", poem.id);
    assert.ok(poem.author.length > 0, poem.id);
    assert.equal(poem.dynasty, "唐", poem.id);
    assert.ok(Array.isArray(poem.lines) && poem.lines.length > 0, poem.id);
    assert.ok((SCENES as readonly string[]).includes(poem.scene), poem.id);
    assert.ok(Array.isArray(poem.refs) && poem.refs.length >= 1, poem.id);
    for (const ref of poem.refs) {
      assert.match(ref, /^https?:\/\//, `${poem.id} bad ref ${ref}`);
    }
  }
});

test("每首不超过 8 句，没有非法空行", () => {
  for (const poem of zhPoems) {
    const joined = poem.lines.join("");
    const sentences = joined.match(/[，。？！；]/g) ?? [];
    assert.ok(
      sentences.length > 0 && sentences.length <= 8,
      `${poem.id} has ${sentences.length} sentences`,
    );
    assert.notEqual(poem.lines[0], "", poem.id);
    assert.notEqual(poem.lines[poem.lines.length - 1], "", poem.id);
    for (let i = 0; i < poem.lines.length; i++) {
      if (poem.lines[i] === "") {
        assert.notEqual(poem.lines[i - 1], "", `${poem.id} double blank`);
      } else {
        assert.ok(poem.lines[i].trim().length > 0, poem.id);
      }
    }
  }
});

test("10 个 scene 每个至少 2 首", () => {
  for (const scene of SCENES) {
    const count = zhPoems.filter((poem) => poem.scene === scene).length;
    assert.ok(count >= 2, `scene ${scene} has ${count}`);
  }
});

test("同一作者不超过 6 首", () => {
  const byAuthor = new Map<string, number>();
  for (const poem of zhPoems) {
    byAuthor.set(poem.author, (byAuthor.get(poem.author) ?? 0) + 1);
  }
  for (const [author, count] of byAuthor) {
    assert.ok(count <= 6, `${author} has ${count}`);
  }
});

test("有来源的字段：source/year/background 非空时格式与句数合理", () => {
  for (const poem of zhPoems) {
    if (poem.source !== undefined) {
      assert.ok(poem.source.trim().length > 0, poem.id);
    }
    if (poem.year !== undefined) {
      assert.ok(poem.year.trim().length > 0, poem.id);
    }
    if (poem.background !== undefined) {
      assert.ok(poem.background.trim().length > 0, poem.id);
      const sentences = poem.background.match(/[。！？]/g) ?? [];
      assert.ok(
        sentences.length >= 1 && sentences.length <= 3,
        `${poem.id} background has ${sentences.length} sentences`,
      );
    }
  }
  // 每首都有出处；background 可选（没有可靠依据就不写），有年份的至少 1 首
  assert.ok(zhPoems.filter((p) => p.source).length >= 50);
  assert.ok(zhPoems.filter((p) => p.year).length >= 1);
});

test("refs 至少含一个真的收录这首诗原文的来源；有 background 时有支持该事实的参考页", () => {
  for (const poem of zhPoems) {
    const textRef = poem.refs.some(
      (ref) => ref.includes("github.com/chinese-poetry/chinese-poetry") || ref.includes("wikisource.org"),
    );
    assert.ok(textRef, `${poem.id} 缺少收录原文的 ref`);
    if (poem.background) {
      if (poem.id === "zh-libai-jingyesi") {
        assert.ok(poem.refs.some((ref) => ref.includes("zh.wikisource.org/wiki/靜夜思")), poem.id);
      } else {
        assert.ok(
          poem.refs.some((ref) => ref.includes("zh.wikipedia.org/wiki/")),
          `${poem.id} 有 background 但缺少支持该事实的维基百科页`,
        );
      }
    }
  }
});

test("v0.3 原有的 5 首原样保留（文字一字不差）", () => {
  const expected: Record<string, { title: string; author: string; lines: string[] }> = {
    "zh-wangwei-shanju-qiuming": {
      title: "山居秋暝",
      author: "王维",
      lines: [
        "空山新雨后，天气晚来秋。",
        "明月松间照，清泉石上流。",
        "竹喧归浣女，莲动下渔舟。",
        "随意春芳歇，王孙自可留。",
      ],
    },
    "zh-libai-jingyesi": {
      title: "静夜思",
      author: "李白",
      lines: ["床前明月光，疑是地上霜。", "举头望明月，低头思故乡。"],
    },
    "zh-wangwei-luzhai": {
      title: "鹿柴",
      author: "王维",
      lines: ["空山不见人，但闻人语响。", "返景入深林，复照青苔上。"],
    },
    "zh-liuzongyuan-jiangxue": {
      title: "江雪",
      author: "柳宗元",
      lines: ["千山鸟飞绝，万径人踪灭。", "孤舟蓑笠翁，独钓寒江雪。"],
    },
    "zh-wangzhihuan-deng-guanque-lou": {
      title: "登鹳雀楼",
      author: "王之涣",
      lines: ["白日依山尽，黄河入海流。", "欲穷千里目，更上一层楼。"],
    },
  };
  for (const [id, want] of Object.entries(expected)) {
    const poem = zhPoems.find((p) => p.id === id);
    assert.ok(poem, id);
    assert.equal(poem.title, want.title);
    assert.equal(poem.author, want.author);
    assert.equal(poem.dynasty, "唐");
    assert.deepEqual(poem.lines, want.lines);
  }
});
