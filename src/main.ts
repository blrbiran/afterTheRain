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
  pagerDotStates,
  pagerLabel,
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

const pagerLabelEl = document.createElement("span");
pagerLabelEl.className = "sr-only";
const dotsEl = document.createElement("span");
dotsEl.className = "dots";
dotsEl.setAttribute("aria-hidden", "true");
const pagerEl = document.createElement("div");
pagerEl.className = "pager";
pagerEl.setAttribute("role", "status");
pagerEl.setAttribute("aria-live", "polite");
pagerEl.append(pagerLabelEl, dotsEl);

const bodyEl = document.createElement("div");
bodyEl.className = "body";
bodyEl.append(headEl, contentEl, sourceEl, actionsEl, pagerEl);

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
  return poem.author;
}

function displayedTitle(poem: Poem): string {
  if (!poem.title) {
    return "";
  }
  return language === "zh" ? `《${poem.title}》` : poem.title;
}

function applyLanguage(tag: string) {
  language = languageFromTag(tag);
  pool = poemsByLanguage[language];
  nextButton.textContent = buttonLabels[language];
  aboutButton.textContent = backgroundLabels[language];
}

function renderContent(poem: Poem) {
  const mode = backgroundMode(poem, showingBackground);
  const verses = document.createElement("div");
  verses.className = "verses";
  poem.lines.forEach((line) => {
    const p = document.createElement("p");
    p.className = "verse";
    p.textContent = line;
    verses.append(p);
  });
  const children: HTMLElement[] = [verses];
  if (mode === "below" && poem.background) {
    const p = document.createElement("p");
    p.className = "background";
    p.textContent = poem.background;
    children.push(p);
  }
  contentEl.replaceChildren(...children);
  aboutButton.setAttribute("aria-pressed", String(mode === "below"));
}

function renderPager() {
  const total = draw.length;
  const dots = pagerDotStates(index, total).map((isCurrent) => {
    const dot = document.createElement("span");
    dot.className = isCurrent ? "dot current" : "dot";
    return dot;
  });
  dotsEl.replaceChildren(...dots);
  pagerLabelEl.textContent = pagerLabel(language, index, total);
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
  renderPager();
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
  // 隐藏期间若菜单切换过语言且事件未送达，显示前按 Rust 当前解析结果同步一次
  try {
    const tag = await invoke<string>("system_language");
    if (languageFromTag(tag) !== language) {
      applyLanguage(tag);
    }
  } catch {
    // 保持当前语言
  }
  draw = drawFive(pool, draw.length > 0 ? draw : null);
  index = 0;
  const urls = [...new Set(draw.map((poem) => sceneUrl(poem.scene)))];
  await Promise.all(urls.map(preloadImage));
  renderPoem();
  await requestLayout();
  await invoke("card_ready");
}

// 菜单「诗词语言」切换：先备好新语言诗池的 5 首与配图，再一次性替换当前卡片并重算高度。
// 不调用 card_ready/show：隐藏时保持隐藏；已显示时由 fit_card_height 按窗口所在屏重锚。
async function switchLanguage(tag: string) {
  const nextLanguage = languageFromTag(tag);
  const nextPool = poemsByLanguage[nextLanguage];
  const nextDraw = drawFive(nextPool, draw.length > 0 ? draw : null);
  const urls = [...new Set(nextDraw.map((poem) => sceneUrl(poem.scene)))];
  await Promise.all(urls.map(preloadImage));
  language = nextLanguage;
  pool = nextPool;
  draw = nextDraw;
  index = 0;
  nextButton.textContent = buttonLabels[language];
  aboutButton.textContent = backgroundLabels[language];
  renderPoem();
  await requestLayout();
}

async function main() {
  const tag = await invoke<string>("system_language");
  applyLanguage(tag);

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

  let queue: Promise<void> = Promise.resolve();
  const enqueue = (task: () => Promise<void>) => {
    queue = queue.then(task, task);
  };

  await listen<boolean>("background-default-changed", (event) => {
    defaultBackground = Boolean(event.payload);
    if (draw.length > 0) {
      renderPoem();
      void requestLayout();
    }
  });

  await listen<string>("language-changed", (event) => {
    enqueue(() => switchLanguage(String(event.payload)));
  });

  await listen("prepare-show", () => {
    enqueue(prepareShow);
  });

  await invoke("frontend_ready");
}

void main();
