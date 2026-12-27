import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  backgroundLabels,
  buttonLabels,
  languageFromTag,
  poemsByLanguage,
  type Language,
  type Poem,
} from "./poems/index.ts";
import { sceneUrl } from "./scenes.ts";
import {
  backgroundMode,
  cycleNext,
  cyclePrev,
  drawFive,
  toggleBackground,
} from "./selection.ts";
import "./styles.css";

const card = document.querySelector<HTMLElement>("#card")!;

// 离屏测量容器：克隆卡片后按内容自然高度量高，不影响屏幕上的卡片。
const measureWrap = document.createElement("div");
measureWrap.className = "measure-wrap";
measureWrap.setAttribute("aria-hidden", "true");
document.body.append(measureWrap);

const sceneImg = document.createElement("img");
sceneImg.className = "scene-img";
sceneImg.alt = "";
const sceneEl = document.createElement("div");
sceneEl.className = "scene";
sceneEl.append(sceneImg);

const titleEl = document.createElement("h1");
titleEl.className = "title";
const bylineEl = document.createElement("p");
bylineEl.className = "byline";
const headEl = document.createElement("header");
headEl.className = "head";
headEl.append(titleEl, bylineEl);

const contentEl = document.createElement("div");
contentEl.className = "content";

const sourceEl = document.createElement("p");
sourceEl.className = "source";

const aboutButton = document.createElement("button");
aboutButton.type = "button";
aboutButton.className = "about";
const nextButton = document.createElement("button");
nextButton.type = "button";
nextButton.className = "next";
const actionsEl = document.createElement("div");
actionsEl.className = "actions";
actionsEl.append(aboutButton, nextButton);

const bodyEl = document.createElement("div");
bodyEl.className = "body";
bodyEl.append(headEl, contentEl, sourceEl, actionsEl);

card.append(sceneEl, bodyEl);

let language: Language = "zh";
let pool: readonly Poem[] = [];
let draw: readonly Poem[] = [];
let index = 0;
let defaultBackground = false;
let showingBackground = false;

function bylineText(poem: Poem): string {
  if (language === "zh") {
    return poem.dynasty ? `${poem.dynasty} · ${poem.author}` : poem.author;
  }
  if (language === "ja") {
    return `—— ${poem.author}`;
  }
  return poem.author;
}

function displayedTitle(poem: Poem): string {
  if (!poem.title) {
    return "";
  }
  return language === "zh" ? `《${poem.title}》` : poem.title;
}

function renderContent(poem: Poem) {
  const mode = backgroundMode(poem, defaultBackground, showingBackground);
  const children: HTMLElement[] = [];
  if (mode !== "replace") {
    const verses = document.createElement("div");
    verses.className = "verses";
    poem.lines.forEach((line) => {
      const p = document.createElement("p");
      p.className = "verse";
      p.textContent = line;
      verses.append(p);
    });
    children.push(verses);
  }
  if (mode !== "verses" && poem.background) {
    const p = document.createElement("p");
    p.className = "background";
    p.textContent = poem.background;
    children.push(p);
  }
  contentEl.replaceChildren(...children);
  aboutButton.setAttribute("aria-pressed", String(mode !== "verses"));
}

function renderPoem() {
  const poem = draw[index];
  if (!poem) {
    return;
  }
  card.dataset.lang = language;
  sceneImg.src = sceneUrl(poem.scene);
  titleEl.textContent = displayedTitle(poem);
  bylineEl.textContent = bylineText(poem);
  sourceEl.textContent = [poem.source, poem.year].filter(Boolean).join(" · ");
  aboutButton.hidden = !poem.background;
  showingBackground = defaultBackground;
  renderContent(poem);
}

function measureDesiredHeight(): number {
  const clone = card.cloneNode(true) as HTMLElement;
  clone.removeAttribute("id");
  clone.classList.remove("scrollable");
  clone.classList.add("card--measure");
  measureWrap.replaceChildren(clone);
  const height = clone.getBoundingClientRect().height;
  measureWrap.replaceChildren();
  return Math.max(1, Math.ceil(height - 0.01));
}

async function layoutCard(): Promise<void> {
  const desired = measureDesiredHeight();
  let actual = desired;
  try {
    const value = await invoke<number>("fit_card_height", {
      height: desired,
    });
    if (typeof value === "number" && Number.isFinite(value)) {
      actual = value;
    }
  } catch {
    actual = desired;
  }
  card.classList.toggle("scrollable", actual + 0.5 < desired);
}

let layoutQueue: Promise<void> = Promise.resolve();

function requestLayout(): Promise<void> {
  layoutQueue = layoutQueue.then(layoutCard, layoutCard);
  return layoutQueue;
}

function nextPoem() {
  index = cycleNext(index, draw.length);
  renderPoem();
  void requestLayout();
}

function previousPoem() {
  index = cyclePrev(index, draw.length);
  renderPoem();
  void requestLayout();
}

function toggleBackgroundView() {
  const poem = draw[index];
  if (!poem || !poem.background) {
    return;
  }
  showingBackground = toggleBackground(showingBackground, poem);
  renderContent(poem);
  void requestLayout();
}

function preloadImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().then(
          () => resolve(),
          () => resolve(),
        );
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = url;
  });
}

async function prepareShow() {
  draw = drawFive(pool, draw.length > 0 ? draw : null);
  index = 0;
  const urls = [...new Set(draw.map((poem) => sceneUrl(poem.scene)))];
  await Promise.all(urls.map(preloadImage));
  renderPoem();
  await requestLayout();
  await invoke("card_ready");
}

async function main() {
  const tag = await invoke<string>("system_language");
  language = languageFromTag(tag);
  pool = poemsByLanguage[language];
  nextButton.textContent = buttonLabels[language];
  aboutButton.textContent = backgroundLabels[language];

  try {
    defaultBackground = Boolean(await invoke<boolean>("show_background_default"));
  } catch {
    defaultBackground = false;
  }

  draw = drawFive(pool, null);
  renderPoem();
  await requestLayout();

  aboutButton.addEventListener("click", toggleBackgroundView);
  nextButton.addEventListener("click", nextPoem);

  window.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      nextPoem();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      previousPoem();
    } else if (event.key === "Escape") {
      event.preventDefault();
      void getCurrentWindow().hide();
    } else if (event.key === "Enter") {
      if (event.target instanceof HTMLButtonElement) {
        // 让有焦点的按钮自己触发一次点击，避免和全局 Enter 重复处理
        return;
      }
      event.preventDefault();
      toggleBackgroundView();
    }
  });

  await listen<boolean>("background-default-changed", (event) => {
    defaultBackground = Boolean(event.payload);
    if (draw.length > 0) {
      renderPoem();
      void requestLayout();
    }
  });

  let queue: Promise<void> = Promise.resolve();
  await listen("prepare-show", () => {
    queue = queue.then(prepareShow, prepareShow);
  });

  await invoke("frontend_ready");
}

void main();
