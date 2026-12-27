import { enPoems } from "./en.ts";
import type { Poem } from "./types.ts";
import { zhPoems } from "./zh.ts";

export type { Poem, Scene } from "./types.ts";

export type Language = "zh" | "en";

export const poemsByLanguage: Record<Language, readonly Poem[]> = {
  zh: zhPoems,
  en: enPoems,
};

export const buttonLabels: Record<Language, string> = {
  zh: "换一张",
  en: "Next",
};

export const backgroundLabels: Record<Language, string> = {
  zh: "背景",
  en: "About",
};

/** 把系统首选语言标签归到中文／英文：凡中文 Locale 都算中文，其余所有语言都算英文。 */
export function languageFromTag(tag: string): Language {
  const lower = tag.trim().toLowerCase();
  if (lower.startsWith("zh")) {
    return "zh";
  }
  return "en";
}
