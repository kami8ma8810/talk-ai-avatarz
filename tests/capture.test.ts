import assert from "node:assert/strict";
import test from "node:test";
import { validateTabCapture } from "../src/tab-capture.ts";

test("Chrome タブと生きている音声トラックの組み合わせを受け入れる", () => {
  assert.equal(validateTabCapture("browser", "live"), null);
});

test("画面・ウィンドウ・音声なしの共有を拒む", () => {
  assert.equal(validateTabCapture("window", "live"), "not-tab");
  assert.equal(validateTabCapture("monitor", "live"), "not-tab");
  assert.equal(validateTabCapture(undefined, "live"), "not-tab");
  assert.equal(validateTabCapture("browser", undefined), "no-audio");
  assert.equal(validateTabCapture("browser", "ended"), "no-audio");
});
