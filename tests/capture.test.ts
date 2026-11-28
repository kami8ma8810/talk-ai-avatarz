import assert from "node:assert/strict";
import test from "node:test";
import {
  describeCaptureFailure,
  validateTabCapture,
} from "../src/tab-capture.ts";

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

test("練習室にフォーカスがなく共有できないときは、前面に戻す手順を案内する", () => {
  const error = new DOMException(
    "Document is not focused",
    "InvalidStateError",
  );
  assert.match(describeCaptureFailure(error), /練習室のタブを前面に出し/);
});

test("共有が拒否されたときは、共有画面での選び直しを案内する", () => {
  const error = new DOMException("Permission denied", "NotAllowedError");
  assert.match(describeCaptureFailure(error), /共有画面で選択し直してください/);
});
