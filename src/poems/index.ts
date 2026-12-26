import { enPoems } from "./en.ts";
import { jaPoems } from "./ja.ts";
import type { Poem } from "./types.ts";
import { zhPoems } from "./zh.ts";

export type { Poem, Scene } from "./types.ts";

export type Language = "zh" | "ja" | "en";

export const poemsByLanguage: Record<Language, readonly Poem[]> = {
  zh: zhPoems,
  ja: jaPoems,
  en: enPoems,
};

export const buttonLabels: Record<Language, string> = {
  zh: "换一张",
  ja: "次の一句",
  en: "Next",
};

export const backgroundLabels: Record<Language, string> = {
  zh: "背景",
  ja: "背景",
  en: "About",
};

/** 卡片固定高度按语言定：中文、日文 460，英文 540（宽度固定 360）。 */
export function cardHeight(language: Language): number {
  return language === "en" ? 540 : 460;
}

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
