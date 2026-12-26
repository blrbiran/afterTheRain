import type { Scene } from "./poems/types.ts";
import placeholderUrl from "./assets/scenes/_placeholder.svg?url";

const sceneUrls = import.meta.glob("./assets/scenes/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

/** 按 scene 取背景图 URL；正式图还没到位时回退到占位图。 */
export function sceneUrl(scene: Scene): string {
  return sceneUrls[`./assets/scenes/${scene}.svg`] ?? placeholderUrl;
}
