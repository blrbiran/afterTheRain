export type Scene =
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

export interface Poem {
  id: string; // 稳定、唯一，如 zh-wangwei-shanju
  title: string; // 无标题留空、不要编；英文无题诗用通行的首句作题
  author: string;
  dynasty?: string; // 仅中文诗必填
  lines: string[]; // 诗行；空字符串 "" 表示分节
  source?: string; // 出处，查不到就不写（不写「未知」）
  year?: string; // 创作或发表年份，用文字，如「约 759 年」「1885（发表）」
  background?: string; // 历史背景，用这首诗的语言，1-3 句，只写来源事实
  scene: Scene; // 10 个固定值之一
  refs: string[]; // 核对网址，至少 1 个，不显示在卡片上
}
