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
    assert.ok(poem.title.length > 0, poem.id);
    assert.ok(poem.author.length > 0, poem.id);
    assert.ok(typeof poem.dynasty === "string" && poem.dynasty.length > 0, poem.id);
    assert.ok(Array.isArray(poem.lines) && poem.lines.length > 0, poem.id);
    assert.ok((SCENES as readonly string[]).includes(poem.scene), poem.id);
    assert.ok(Array.isArray(poem.refs) && poem.refs.length >= 1, poem.id);
    for (const ref of poem.refs) {
      assert.match(ref, /^https?:\/\//, `${poem.id} bad ref ${ref}`);
    }
  }
});

test("不再只收唐诗：至少 15 首来自其他朝代，覆盖多个朝代", () => {
  const nonTang = zhPoems.filter((poem) => poem.dynasty !== "唐");
  assert.ok(nonTang.length >= 15, `only ${nonTang.length} non-Tang poems`);
  const dynasties = new Set(nonTang.map((poem) => poem.dynasty));
  assert.ok(dynasties.size >= 5, `only dynasties ${[...dynasties].join(",")}`);
  // 词/曲作品写词牌名（标题里含间隔号）
  for (const id of [
    "zh-liqingzhao-rumengling",
    "zh-mazhiyuan-tianjingsha-qiutian",
    "zh-guanhanqing-sikuaiyu-bieqing",
    "zh-liyu-yumeiren",
  ]) {
    const poem = zhPoems.find((p) => p.id === id);
    assert.ok(poem, id);
    assert.match(poem.title, /·/, id);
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

test("至少 25 首有合格的 background，且不写来源套话", () => {
  const withBackground = zhPoems.filter((poem) => poem.background);
  assert.ok(withBackground.length >= 25, `only ${withBackground.length} with background`);
  for (const poem of zhPoems) {
    if (poem.background === undefined) {
      continue;
    }
    assert.ok(poem.background.trim().length > 0, poem.id);
    assert.ok(!/维基百科|维基文库|该页注明|将其列为/.test(poem.background), poem.id);
    assert.ok(!/的代表作之一|代表作之一/.test(poem.background), poem.id);
    const sentences = poem.background.match(/[。！？]/g) ?? [];
    assert.ok(
      sentences.length >= 1 && sentences.length <= 3,
      `${poem.id} background has ${sentences.length} sentences`,
    );
  }
});

test("refs：每首都有能直接打开看到原文的页面（维基文库），不用 JSON 数据文件", () => {
  for (const poem of zhPoems) {
    const hasReadableText = poem.refs.some(
      (ref) => ref.includes("zh.wikisource.org/wiki/") || ref.includes("zh.wikipedia.org/wiki/"),
    );
    assert.ok(hasReadableText, `${poem.id} 缺少可直接打开的来源页`);
    assert.ok(
      poem.refs.some((ref) => ref.includes("zh.wikisource.org/wiki/")),
      `${poem.id} 缺少维基文库原文页`,
    );
    for (const ref of poem.refs) {
      assert.ok(!ref.includes("github.com/chinese-poetry"), `${poem.id} 仍引用 JSON 数据集`);
    }
  }
});

test("source 尽量具体：有出处的诗写卷次或诗集", () => {
  const withSource = zhPoems.filter((poem) => poem.source);
  assert.ok(withSource.length >= 45, `only ${withSource.length} with source`);
  for (const poem of zhPoems) {
    if (poem.source !== undefined) {
      assert.ok(poem.source.startsWith("《"), poem.id);
    }
  }
  // 唐诗里有卷次的应写卷次，不再全部是笼统的《全唐诗》
  const tangWithSource = zhPoems.filter((p) => p.dynasty === "唐" && p.source);
  const withVolume = tangWithSource.filter((p) => /卷/.test(p.source!));
  assert.ok(withVolume.length >= 15, `only ${withVolume.length} with volume`);
  assert.ok(zhPoems.filter((p) => p.year).length >= 1);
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
