// 日文诗词数据：小倉百人一首（47 首）与芭蕉・蕪村・一茶・子規・千代女の俳句（16 首）
// 原文取自日文维基文库《小倉百人一首》、维基百科各句及作者条目（详见 refs）。
// 与 rain-dev 的 src/poems/types.ts 结构兼容；待合并后可直接作为 Poem[] 使用。
type Scene =
  | "rain"
  | "moon"
  | "snow"
  | "river"
  | "sea"
  | "mountain"
  | "spring"
  | "autumn"
  | "sunset"
  | "field";

interface Poem {
  id: string;
  title: string;
  author: string;
  dynasty?: string;
  lines: string[];
  source?: string;
  year?: string;
  background?: string;
  scene: Scene;
  refs: string[];
}

export const jaPoems: Poem[] = [
  {
    id: "ja-ogura-001",
    title: "",
    author: "天智天皇",
    lines: [
      "秋の田の",
      "かりほの庵の",
      "とまをあらみ",
      "わが衣手は",
      "露にぬれつつ",
    ],
    source: "『後撰和歌集』秋中302",
    scene: "field",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-002",
    title: "",
    author: "持統天皇",
    lines: [
      "春過ぎて",
      "夏来にけらし",
      "白妙の",
      "衣ほすてふ",
      "天の香具山",
    ],
    source: "『新古今和歌集』夏175",
    scene: "spring",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-004",
    title: "",
    author: "山部赤人",
    lines: [
      "田子の浦に",
      "打出でてみれば",
      "白妙の",
      "ふじの高嶺に",
      "雪は降りつつ",
    ],
    source: "『新古今和歌集』冬675",
    scene: "snow",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-005",
    title: "",
    author: "猿丸太夫",
    lines: [
      "奥山に",
      "紅葉ふみ分け",
      "なく鹿の",
      "聲きく時ぞ",
      "秋は悲しき",
    ],
    source: "『古今和歌集』秋上215",
    scene: "autumn",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-006",
    title: "",
    author: "中納言家持",
    lines: [
      "かさゝぎの",
      "渡せる橋に",
      "おく霜の",
      "しろきを見れば",
      "夜ぞふけにける",
    ],
    source: "『新古今和歌集』冬620",
    scene: "snow",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-007",
    title: "",
    author: "阿倍仲麻呂",
    lines: [
      "天の原",
      "ふりさけ見れば",
      "春日なる",
      "みかさの山に",
      "出でし月かも",
    ],
    source: "『古今和歌集』羇旅406",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-008",
    title: "",
    author: "喜撰法師",
    lines: [
      "わが庵は",
      "都のたつみ",
      "しかぞ住む",
      "世をうぢ山と",
      "人はいふなり",
    ],
    source: "『古今和歌集』雑下983",
    scene: "mountain",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-009",
    title: "",
    author: "小野小町",
    lines: [
      "花の色は",
      "移りにけりな",
      "徒に",
      "我が身世にふる",
      "ながめせしまに",
    ],
    source: "『古今和歌集』春下113",
    scene: "spring",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-011",
    title: "",
    author: "参議篁",
    lines: [
      "わたの原",
      "八十島かけて",
      "漕ぎ出でぬと",
      "人にはつげよ",
      "あまの釣舟",
    ],
    source: "『古今和歌集』羇旅407",
    scene: "sea",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-013",
    title: "",
    author: "陽成院",
    lines: [
      "筑波嶺の",
      "峯より落つる",
      "みなの川",
      "戀ぞつもりて",
      "淵となりぬる",
    ],
    source: "『後撰和歌集』恋三776",
    scene: "river",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-015",
    title: "",
    author: "光孝天皇",
    lines: [
      "君がため",
      "春の野に出でて",
      "若菜つむ",
      "わが衣手に",
      "雪は降りつつ",
    ],
    source: "『古今和歌集』春上21",
    scene: "spring",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-017",
    title: "",
    author: "在原業平朝臣",
    lines: [
      "ちはやぶる",
      "神代も聞かず",
      "龍田川",
      "から紅に",
      "水くくるとは",
    ],
    source: "『古今和歌集』秋下294",
    scene: "river",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-021",
    title: "",
    author: "素性法師",
    lines: [
      "今来むと",
      "いひしばかりに",
      "長月の",
      "有明の月を",
      "待ち出でつるかな",
    ],
    source: "『古今和歌集』恋四691",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-022",
    title: "",
    author: "文屋康秀",
    lines: [
      "吹くからに",
      "秋の草木の",
      "しをるれば",
      "むべ山風を",
      "あらしといふらむ",
    ],
    source: "『古今和歌集』秋下249",
    scene: "autumn",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-023",
    title: "",
    author: "大江千里",
    lines: [
      "月見れば",
      "千々に物こそ",
      "悲しけれ",
      "わが身ひとつの",
      "秋にはあらねど",
    ],
    source: "『古今和歌集』秋上193",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-024",
    title: "",
    author: "菅家",
    lines: [
      "此の度は",
      "幣もとりあへず",
      "手向山",
      "紅葉の錦",
      "神のまにまに",
    ],
    source: "『古今和歌集』羇旅420",
    scene: "autumn",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-026",
    title: "",
    author: "貞信公",
    lines: [
      "小倉山",
      "峯のもみぢ葉",
      "心あらば",
      "今ひとたびの",
      "みゆき待たなむ",
    ],
    source: "『拾遺和歌集』雑秋1128",
    scene: "autumn",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-028",
    title: "",
    author: "源宗行朝臣",
    lines: [
      "山里は",
      "冬ぞ寂しさ",
      "まさりける",
      "人目も草も",
      "かれぬと思へば",
    ],
    source: "『古今和歌集』冬315",
    scene: "mountain",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-029",
    title: "",
    author: "凡河内躬恒",
    lines: [
      "心あてに",
      "折らばや折らむ",
      "初霜の",
      "置きまどはせる",
      "白菊の花",
    ],
    source: "『古今和歌集』秋下277",
    scene: "autumn",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-030",
    title: "",
    author: "壬生忠岑",
    lines: [
      "有明の",
      "つれなく見えし",
      "別れより",
      "暁ばかり",
      "憂きものはなし",
    ],
    source: "『古今和歌集』恋三625",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-031",
    title: "",
    author: "坂上是則",
    lines: [
      "朝ぼらけ",
      "有明の月と",
      "見るまでに",
      "吉野の里に",
      "降れる白雪",
    ],
    source: "『古今和歌集』冬332",
    scene: "snow",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-032",
    title: "",
    author: "春道列樹",
    lines: [
      "山がはに",
      "風のかけたる",
      "しがらみは",
      "流れもあへぬ",
      "紅葉なりけり",
    ],
    source: "『古今和歌集』秋下303",
    scene: "river",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-033",
    title: "",
    author: "紀友則",
    lines: [
      "久方の",
      "光のどけき",
      "春の日に",
      "しづごころなく",
      "花の散るらむ",
    ],
    source: "『古今和歌集』春下84",
    scene: "spring",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-035",
    title: "",
    author: "紀貫之",
    lines: [
      "人はいさ",
      "心もしらず",
      "ふるさとは",
      "花ぞ昔の",
      "香ににほひける",
    ],
    source: "『古今和歌集』春上42",
    scene: "spring",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-036",
    title: "",
    author: "清原深養父",
    lines: [
      "夏の夜は",
      "まだ宵ながら",
      "あけぬるを",
      "雲のいづこに",
      "月宿るらむ",
    ],
    source: "『古今和歌集』夏166",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-037",
    title: "",
    author: "文屋朝康",
    lines: [
      "白露に",
      "風の吹きしく",
      "秋の野は",
      "つらぬきとめぬ",
      "玉ぞ散りける",
    ],
    source: "『後撰和歌集』秋中308",
    scene: "field",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-042",
    title: "",
    author: "清原元輔",
    lines: [
      "契りきな",
      "かたみに袖を",
      "しぼりつつ",
      "末の松山",
      "浪こさじとは",
    ],
    source: "後拾遺集恋四770",
    scene: "sea",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-046",
    title: "",
    author: "曽根好忠",
    lines: [
      "由良の戸を",
      "わたる舟人",
      "楫をたえ",
      "行方もしらぬ",
      "戀の道かな",
    ],
    source: "『新古今和歌集』恋一1071",
    scene: "sea",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-047",
    title: "",
    author: "恵慶法師",
    lines: [
      "八重葎",
      "しげれる宿の",
      "さびしきに",
      "人こそ見えね",
      "秋はきにけり",
    ],
    source: "『拾遺和歌集』秋140",
    scene: "field",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-048",
    title: "",
    author: "源重之",
    lines: [
      "風をいたみ",
      "岩うつ浪の",
      "おのれのみ",
      "砕けてものを",
      "思ふ頃かな",
    ],
    source: "『詞花和歌集』恋上210",
    scene: "sea",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-055",
    title: "",
    author: "大納言公任",
    lines: [
      "瀧の音は",
      "たえて久しく",
      "なりぬれど",
      "名こそ流れて",
      "なほ聞えけれ",
    ],
    source: "『千載和歌集』雑上1035",
    scene: "mountain",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-057",
    title: "",
    author: "紫式部",
    lines: [
      "廻り逢ひて",
      "見しやそれとも",
      "わかぬまに",
      "雲がくれにし",
      "夜半の月かな",
    ],
    source: "『新古今和歌集』雑上1497",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-060",
    title: "",
    author: "小式部内侍",
    lines: [
      "大江山",
      "いくのの道の",
      "遠ければ",
      "まだふみも見ず",
      "天の橋立",
    ],
    source: "『金葉和歌集』雑上586",
    scene: "mountain",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-064",
    title: "",
    author: "権中納言定頼",
    lines: [
      "朝ぼらけ",
      "宇治の川霧",
      "絶えだえに",
      "あらはれ渡る",
      "瀬々の網代木",
    ],
    source: "『千載和歌集』冬419",
    scene: "river",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-069",
    title: "",
    author: "能因法師",
    lines: [
      "嵐ふく",
      "三室の山の",
      "もみぢ葉は",
      "龍田の川の",
      "錦なりけり",
    ],
    source: "後拾遺集秋下366",
    scene: "autumn",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-070",
    title: "",
    author: "良暹法師",
    lines: [
      "寂しさに",
      "宿を立ち出でて",
      "眺むれば",
      "いづくも同じ",
      "秋の夕暮",
    ],
    source: "後拾遺集秋上333",
    scene: "sunset",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-071",
    title: "",
    author: "大納言経信",
    lines: [
      "夕されば",
      "門田の稲葉",
      "おとづれて",
      "あしのまろやに",
      "秋風ぞ吹く",
    ],
    source: "『金葉和歌集』秋183",
    scene: "field",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-076",
    title: "",
    author: "法性寺入道前関白太政大臣",
    lines: [
      "わたの原",
      "漕ぎ出でて見れば",
      "久方の",
      "雲居にまがふ",
      "沖つ白浪",
    ],
    source: "『詞花和歌集』雑下380",
    scene: "sea",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-078",
    title: "",
    author: "源兼昌",
    lines: [
      "淡路島",
      "かよふ千鳥の",
      "鳴く声に",
      "いくよ寝覚めぬ",
      "須磨の関守",
    ],
    source: "『金葉和歌集』冬288",
    scene: "sea",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-079",
    title: "",
    author: "左京大夫顕輔",
    lines: [
      "秋風に",
      "たなびく雲の",
      "絶間より",
      "もれ出づる月の",
      "影のさやけさ",
    ],
    source: "『新古今和歌集』秋上413",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-081",
    title: "",
    author: "後徳大寺左大臣",
    lines: [
      "ほととぎす",
      "鳴きつる方を",
      "眺むれば",
      "ただ有明の",
      "月ぞ残れる",
    ],
    source: "『千載和歌集』夏161",
    scene: "moon",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-087",
    title: "",
    author: "寂蓮法師",
    lines: [
      "村雨の",
      "露もまだひぬ",
      "槙の葉に",
      "霧立ちのぼる",
      "秋の夕暮",
    ],
    source: "『新古今和歌集』秋下491",
    scene: "rain",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-093",
    title: "",
    author: "鎌倉右大臣",
    lines: [
      "世の中は",
      "常にもがもな",
      "渚こぐ",
      "海士の小舟の",
      "綱手かなしも",
    ],
    source: "『新勅撰和歌集』羇旅525",
    scene: "sea",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-094",
    title: "",
    author: "参議雅経",
    lines: [
      "みよし野の",
      "山の秋風",
      "小夜更けて",
      "故郷寒く",
      "衣うつなり",
    ],
    source: "『新古今和歌集』秋下483",
    scene: "autumn",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-096",
    title: "",
    author: "入道前太政大臣",
    lines: [
      "花さそふ",
      "あらしの庭の",
      "雪ならで",
      "ふりゆくものは",
      "我が身なりけり",
    ],
    source: "『新勅撰和歌集』雑一1052",
    scene: "spring",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-097",
    title: "",
    author: "権中納言定家",
    lines: [
      "来ぬ人を",
      "松帆の浦の",
      "夕なぎに",
      "焼くや藻塩の",
      "身もこがれつつ",
    ],
    source: "『新勅撰和歌集』恋三849",
    scene: "sunset",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-ogura-098",
    title: "",
    author: "従二位家隆",
    lines: [
      "風そよぐ",
      "楢の小川の",
      "夕ぐれは",
      "みそぎぞ夏の",
      "しるしなりける",
    ],
    source: "『新勅撰和歌集』夏192",
    scene: "river",
    refs: [
      "https://ja.wikisource.org/wiki/%E5%B0%8F%E5%80%89%E7%99%BE%E4%BA%BA%E4%B8%80%E9%A6%96",
    ],
  },
  {
    id: "ja-basho-furuike",
    title: "",
    author: "松尾芭蕉",
    lines: [
      "古池や",
      "蛙飛びこむ",
      "水の音",
    ],
    source: "『蛙合』",
    year: "1686年",
    background: "貞享3年（1686年）刊の『蛙合』に収められ、深川の芭蕉庵で行われた蛙の句合に関わる句とされる。蕉風俳諧を象徴する一句。",
    scene: "river",
    refs: [
      "https://ja.wikipedia.org/wiki/%E5%8F%A4%E6%B1%A0%E3%82%84%E8%9B%99%E9%A3%9B%E3%81%B3%E3%81%93%E3%82%80%E6%B0%B4%E3%81%AE%E9%9F%B3",
      "https://ja.wikipedia.org/wiki/%E6%9D%BE%E5%B0%BE%E8%8A%AD%E8%95%89",
    ],
  },
  {
    id: "ja-basho-shizukasa",
    title: "",
    author: "松尾芭蕉",
    lines: [
      "閑さや",
      "岩にしみ入る",
      "蝉の声",
    ],
    source: "『おくのほそ道』",
    year: "1689年",
    background: "元禄2年（1689年）、『おくのほそ道』の旅で訪れた立石寺（山寺）で詠まれた句。",
    scene: "mountain",
    refs: [
      "https://ja.wikipedia.org/wiki/%E9%96%91%E3%81%95%E3%82%84%E5%B2%A9%E3%81%AB%E3%81%97%E3%81%BF%E5%85%A5%E3%82%8B%E8%9D%89%E3%81%AE%E5%A3%B0",
      "https://ja.wikipedia.org/wiki/%E3%81%8A%E3%81%8F%E3%81%AE%E3%81%BB%E3%81%9D%E9%81%93",
    ],
  },
  {
    id: "ja-basho-samidare",
    title: "",
    author: "松尾芭蕉",
    lines: [
      "五月雨を",
      "あつめて早し",
      "最上川",
    ],
    source: "『おくのほそ道』",
    year: "1689年",
    background: "元禄2年（1689年）、『おくのほそ道』の旅で最上川を下る途中に詠まれた句。",
    scene: "rain",
    refs: [
      "https://ja.wikipedia.org/wiki/%E3%81%8A%E3%81%8F%E3%81%AE%E3%81%BB%E3%81%9D%E9%81%93",
      "https://ja.wikipedia.org/wiki/%E6%9D%BE%E5%B0%BE%E8%8A%AD%E8%95%89",
    ],
  },
  {
    id: "ja-buson-nanohana",
    title: "",
    author: "与謝蕪村",
    lines: [
      "菜の花や",
      "月は東に",
      "日は西に",
    ],
    scene: "spring",
    refs: [
      "https://ja.wikipedia.org/wiki/%E4%B8%8E%E8%AC%9D%E8%95%AA%E6%9D%91",
    ],
  },
  {
    id: "ja-buson-harunoumi",
    title: "",
    author: "与謝蕪村",
    lines: [
      "春の海",
      "終日のたり",
      "のたりかな",
    ],
    scene: "sea",
    refs: [
      "https://ja.wikipedia.org/wiki/%E4%B8%8E%E8%AC%9D%E8%95%AA%E6%9D%91",
    ],
  },
  {
    id: "ja-basho-aratato",
    title: "",
    author: "松尾芭蕉",
    lines: [
      "あらたふと",
      "青葉若葉の",
      "日の光",
    ],
    source: "『おくのほそ道』",
    year: "1689年",
    background: "元禄2年（1689年）、『おくのほそ道』の旅の途中、日光で詠まれた句。",
    scene: "mountain",
    refs: [
      "https://ja.wikipedia.org/wiki/%E3%81%8A%E3%81%8F%E3%81%AE%E3%81%BB%E3%81%9D%E9%81%93",
    ],
  },
  {
    id: "ja-basho-araumi",
    title: "",
    author: "松尾芭蕉",
    lines: [
      "荒海や",
      "佐渡によこたふ",
      "天の河",
    ],
    source: "『おくのほそ道』",
    year: "1689年",
    background: "元禄2年（1689年）、『おくのほそ道』の旅で出雲崎から佐渡島を望んで詠まれた句。",
    scene: "sea",
    refs: [
      "https://ja.wikipedia.org/wiki/%E3%81%8A%E3%81%8F%E3%81%AE%E3%81%BB%E3%81%9D%E9%81%93",
      "https://ja.wikipedia.org/wiki/%E6%9D%BE%E5%B0%BE%E8%8A%AD%E8%95%89",
    ],
  },
  {
    id: "ja-basho-ishiyama",
    title: "",
    author: "松尾芭蕉",
    lines: [
      "石山の",
      "石より白し",
      "秋の風",
    ],
    source: "『おくのほそ道』",
    year: "1689年",
    background: "元禄2年（1689年）、『おくのほそ道』の旅で那谷寺を訪れた際に詠まれた句。",
    scene: "autumn",
    refs: [
      "https://ja.wikipedia.org/wiki/%E3%81%8A%E3%81%8F%E3%81%AE%E3%81%BB%E3%81%9D%E9%81%93",
    ],
  },
  {
    id: "ja-buson-botan",
    title: "",
    author: "与謝蕪村",
    lines: [
      "牡丹散りて",
      "打かさなりぬ",
      "二三片",
    ],
    scene: "spring",
    refs: [
      "https://ja.wikipedia.org/wiki/%E4%B8%8E%E8%AC%9D%E8%95%AA%E6%9D%91",
    ],
  },
  {
    id: "ja-issa-yukitokete",
    title: "",
    author: "小林一茶",
    lines: [
      "雪とけて",
      "村いっぱいの",
      "子どもかな",
    ],
    year: "1814年",
    background: "文化11年（1814年）早春、結婚を控えた52歳の頃の作とされる。雪解けの喜びを詠んだ句。",
    scene: "snow",
    refs: [
      "https://ja.wikipedia.org/wiki/%E5%B0%8F%E6%9E%97%E4%B8%80%E8%8C%B6",
    ],
  },
  {
    id: "ja-issa-meigetsu",
    title: "",
    author: "小林一茶",
    lines: [
      "名月を",
      "取ってくれろと",
      "泣く子かな",
    ],
    source: "『おらが春』",
    scene: "moon",
    refs: [
      "https://ja.wikipedia.org/wiki/%E5%B0%8F%E6%9E%97%E4%B8%80%E8%8C%B6",
      "https://ja.wikipedia.org/wiki/%E3%81%8A%E3%82%89%E3%81%8C%E6%98%A5",
    ],
  },
  {
    id: "ja-issa-medetasa",
    title: "",
    author: "小林一茶",
    lines: [
      "目出度さも",
      "ちう位也",
      "おらが春",
    ],
    source: "『おらが春』",
    year: "1819年",
    background: "『おらが春』の巻頭に置かれた句で、書名はこの句に由来する。同書は一茶が文政2年（1819年）の一年を綴った俳諧俳文集。",
    scene: "spring",
    refs: [
      "https://ja.wikipedia.org/wiki/%E3%81%8A%E3%82%89%E3%81%8C%E6%98%A5",
      "https://ja.wikipedia.org/wiki/%E5%B0%8F%E6%9E%97%E4%B8%80%E8%8C%B6",
    ],
  },
  {
    id: "ja-issa-yasegaeru",
    title: "",
    author: "小林一茶",
    lines: [
      "やせ蛙",
      "負けるな一茶",
      "是にあり",
    ],
    scene: "field",
    refs: [
      "https://ja.wikipedia.org/wiki/%E5%B0%8F%E6%9E%97%E4%B8%80%E8%8C%B6",
    ],
  },
  {
    id: "ja-shiki-kakikuheba",
    title: "",
    author: "正岡子規",
    lines: [
      "柿くへば",
      "鐘が鳴るなり",
      "法隆寺",
    ],
    source: "『海南新聞』（1895年11月8日）",
    year: "1895年",
    background: "1895年（明治28年）の奈良旅行で法隆寺を訪れた際に詠んだ句。子規の代表作の一つ。",
    scene: "autumn",
    refs: [
      "https://ja.wikipedia.org/wiki/%E6%9F%BF%E3%81%8F%E3%81%B8%E3%81%B0%E9%90%98%E3%81%8C%E9%B3%B4%E3%82%8B%E3%81%AA%E3%82%8A%E6%B3%95%E9%9A%86%E5%AF%BA",
    ],
  },
  {
    id: "ja-shiki-akatonbo",
    title: "",
    author: "正岡子規",
    lines: [
      "赤とんぼ",
      "筑波に雲も",
      "なかりけり",
    ],
    scene: "autumn",
    refs: [
      "https://ja.wikipedia.org/wiki/%E6%AD%A3%E5%B2%A1%E5%AD%90%E8%A6%8F",
    ],
  },
  {
    id: "ja-chiyo-asagao",
    title: "",
    author: "加賀千代女",
    lines: [
      "朝顔に",
      "つるべ取られて",
      "もらい水",
    ],
    background: "35歳のときの作とされ、のちに「朝顔や」と詠み直された。",
    scene: "autumn",
    refs: [
      "https://ja.wikipedia.org/wiki/%E5%8A%A0%E8%B3%80%E5%8D%83%E4%BB%A3%E5%A5%B3",
    ],
  },
];
