import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentPoem,
  goBack,
  goForward,
  startHistory,
} from "../src/history.ts";
import { poems } from "../src/poems.ts";

const COUNT = poems.zh.length;

test("打开应用时是第一首，在最早一首按左方向键没有反应", () => {
  const start = startHistory(0);
  assert.equal(currentPoem(start), 0);
  const back = goBack(start);
  assert.equal(back, start);
  assert.equal(currentPoem(back), 0);
  assert.equal(back.seen.length, 1);
});

test("左方向键可以一直退到第一首，到头再按没反应", () => {
  let h = startHistory(0);
  const visited = [currentPoem(h)];
  for (let i = 0; i < 4; i++) {
    h = goForward(h, COUNT, () => i * 0.17);
    visited.push(currentPoem(h));
  }
  assert.equal(h.seen.length, 5);
  for (let i = 3; i >= 0; i--) {
    h = goBack(h);
    assert.equal(currentPoem(h), visited[i]);
  }
  const earliest = goBack(h);
  assert.equal(earliest, h);
  assert.equal(currentPoem(earliest), visited[0]);
});

test("退回去后按右方向键沿原顺序前进，走到最新一首再随机换新", () => {
  let h = startHistory(0);
  for (let i = 0; i < 3; i++) {
    h = goForward(h, COUNT, () => 0.4);
  }
  const seen = [...h.seen];
  assert.equal(seen.length, 4);

  // 退到第一首
  h = goBack(goBack(goBack(h)));
  assert.equal(currentPoem(h), seen[0]);

  // 沿原顺序往前走，每步都等于之前看过的顺序
  for (let i = 1; i < seen.length; i++) {
    h = goForward(h, COUNT, () => 0);
    assert.equal(currentPoem(h), seen[i]);
    assert.equal(h.seen.length, seen.length);
  }

  // 已在最新一首，再按右键才随机换新，而且不等于当前这首
  const newest = currentPoem(h);
  h = goForward(h, COUNT, () => 0);
  assert.equal(h.seen.length, seen.length + 1);
  assert.notEqual(currentPoem(h), newest);
  assert.equal(currentPoem(h), h.seen[h.seen.length - 1]);
});

test("随机换新永远不连着出现同一首，历史里保留完整顺序", () => {
  let h = startHistory(0);
  const visited = [0];
  for (let i = 0; i < 200; i++) {
    const prev = currentPoem(h);
    h = goForward(h, COUNT);
    const now = currentPoem(h);
    assert.notEqual(now, prev);
    assert.ok(now >= 0 && now < COUNT);
    visited.push(now);
  }
  assert.deepEqual([...h.seen], visited);
  assert.equal(h.position, visited.length - 1);

  let back = h;
  for (let i = visited.length - 1; i >= 0; i--) {
    assert.equal(currentPoem(back), visited[i]);
    if (i > 0) {
      back = goBack(back);
    }
  }
  assert.equal(goBack(back), back);
});
