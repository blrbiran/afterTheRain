import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  currentPoem,
  goBack,
  goForward,
  startHistory,
  type PoemHistory,
} from "./history.ts";
import { poems } from "./poems.ts";
import "./styles.css";

const card = document.querySelector<HTMLElement>("#card")!;

const poemEl = document.createElement("div");
poemEl.className = "poem";

const nextButton = document.createElement("button");
nextButton.type = "button";
nextButton.className = "next";
nextButton.textContent = "换一张";

card.append(poemEl, nextButton);

let history: PoemHistory = startHistory(0);

function showPoem(index: number) {
  const poem = poems[index];

  const title = document.createElement("span");
  title.className = "title";
  title.textContent = poem.title;

  const author = document.createElement("span");
  author.className = "author";
  author.textContent = poem.author;

  const head = document.createElement("p");
  head.className = "head";
  head.append(title, " ", author);

  const verses = poem.lines.map((line) => {
    const p = document.createElement("p");
    p.className = "verse";
    p.textContent = line;
    return p;
  });

  poemEl.replaceChildren(head, ...verses);
}

function nextPoem() {
  history = goForward(history);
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
