import { getCurrentWindow } from "@tauri-apps/api/window";
import { nextPoemIndex, poems } from "./poems";
import "./styles.css";

const card = document.querySelector<HTMLElement>("#card")!;

const poemEl = document.createElement("div");
poemEl.className = "poem";

const nextButton = document.createElement("button");
nextButton.type = "button";
nextButton.className = "next";
nextButton.textContent = "换一张";

card.append(poemEl, nextButton);

let current = 0;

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
  current = nextPoemIndex(current);
  showPoem(current);
}

nextButton.addEventListener("click", nextPoem);

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight") {
    event.preventDefault();
    nextPoem();
  } else if (event.key === "Escape") {
    event.preventDefault();
    getCurrentWindow().hide();
  }
});

showPoem(current);
