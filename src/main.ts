import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  currentPoem,
  goBack,
  goForward,
  startHistory,
  type PoemHistory,
} from "./history.ts";
import {
  buttonLabels,
  headParts,
  languageFromTag,
  poems,
  type Language,
} from "./poems.ts";
import "./styles.css";

const card = document.querySelector<HTMLElement>("#card")!;

const poemEl = document.createElement("div");
poemEl.className = "poem";

const nextButton = document.createElement("button");
nextButton.type = "button";
nextButton.className = "next";

card.append(poemEl, nextButton);

async function main() {
  const tag = await invoke<string>("system_language");
  const language: Language = languageFromTag(tag);
  const bundle = poems[language];

  card.dataset.lang = language;
  nextButton.textContent = buttonLabels[language];

  let history: PoemHistory = startHistory(0);

  function showPoem(index: number) {
    const poem = bundle[index];

    const head = document.createElement("p");
    head.className = "head";
    for (const part of headParts(poem, language)) {
      if (part.kind === "separator") {
        head.append(part.text);
      } else {
        const span = document.createElement("span");
        span.className = part.kind;
        span.textContent = part.text;
        head.append(span);
      }
    }

    const verses = poem.lines.map((line) => {
      const p = document.createElement("p");
      p.className = "verse";
      p.textContent = line;
      return p;
    });

    poemEl.replaceChildren(head, ...verses);
  }

  function nextPoem() {
    history = goForward(history, bundle.length);
    showPoem(currentPoem(history));
  }

  function previousPoem() {
    const back = goBack(history);
    if (back === history) {
      return;
    }
    history = back;
    showPoem(currentPoem(history));
  }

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
      getCurrentWindow().hide();
    }
  });

  showPoem(currentPoem(history));
}

void main();
