export type Language = "zh" | "ja" | "en";

export interface Poem {
  title: string;
  author: string;
  /** 诗行；空字符串表示分节的空行。日文俳句没有标题，title 留空。 */
  lines: readonly string[];
}

export interface HeadPart {
  kind: "title" | "separator" | "author";
  text: string;
}

export const buttonLabels: Record<Language, string> = {
  zh: "换一张",
  ja: "次の一句",
  en: "Next",
};

export const poems: Record<Language, readonly Poem[]> = {
  zh: [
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
      lines: ["床前明月光，疑是地上霜。", "举头望明月，低头思故乡。"],
    },
    {
      title: "《鹿柴》",
      author: "唐 · 王维",
      lines: ["空山不见人，但闻人语响。", "返景入深林，复照青苔上。"],
    },
    {
      title: "《江雪》",
      author: "唐 · 柳宗元",
      lines: ["千山鸟飞绝，万径人踪灭。", "孤舟蓑笠翁，独钓寒江雪。"],
    },
    {
      title: "《登鹳雀楼》",
      author: "唐 · 王之涣",
      lines: ["白日依山尽，黄河入海流。", "欲穷千里目，更上一层楼。"],
    },
  ],
  ja: [
    {
      title: "",
      author: "松尾芭蕉",
      lines: ["古池や", "蛙飛びこむ", "水の音"],
    },
    {
      title: "",
      author: "松尾芭蕉",
      lines: ["閑さや", "岩にしみ入る", "蝉の声"],
    },
    {
      title: "",
      author: "松尾芭蕉",
      lines: ["五月雨を", "あつめて早し", "最上川"],
    },
    {
      title: "",
      author: "与謝蕪村",
      lines: ["菜の花や", "月は東に", "日は西に"],
    },
    {
      title: "",
      author: "与謝蕪村",
      lines: ["春の海", "終日のたり", "のたりかな"],
    },
  ],
  en: [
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
  ],
};

/** 把系统首选语言标签归到中文／日文／英文（其他语言都算英文）。 */
export function languageFromTag(tag: string): Language {
  const lower = tag.trim().toLowerCase();
  if (lower.startsWith("zh")) {
    return "zh";
  }
  if (lower.startsWith("ja")) {
    return "ja";
  }
  return "en";
}

/** 卡片标题行由哪几段组成：中文「《题》 作者」，英文「Title — Author」，日文只有作者行。 */
export function headParts(poem: Poem, language: Language): HeadPart[] {
  if (language === "zh") {
    return [
      { kind: "title", text: poem.title },
      { kind: "separator", text: " " },
      { kind: "author", text: poem.author },
    ];
  }
  if (language === "en") {
    return [
      { kind: "title", text: poem.title },
      { kind: "separator", text: " — " },
      { kind: "author", text: poem.author },
    ];
  }
  return [{ kind: "author", text: `—— ${poem.author}` }];
}

/** 从当前首之外的 count - 1 首里随机挑一首，返回新的下标。 */
export function nextPoemIndex(
  current: number,
  count: number,
  random: () => number = Math.random,
): number {
  const step = 1 + Math.floor(random() * (count - 1));
  return (current + step) % count;
}
