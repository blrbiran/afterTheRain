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

/**
 * 把 Rust `system_language` 的返回值映射到诗词语言。
 * 首选语言与手动偏好判定已在 Rust 侧完成（返回 "zh"/"en"），
 * 这里只认 "zh"，其余一律英文。
 */
export function languageFromTag(tag: string): Language {
  return tag.trim().toLowerCase() === "zh" ? "zh" : "en";
}
