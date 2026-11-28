import assert from "node:assert/strict";
import { test } from "node:test";
import { createAvatarGaze } from "../src/avatar-gaze.ts";

test("視線を外した方向へ首と両目を向け、発話中に正面へ戻る", () => {
  const gaze = createAvatarGaze(() => 0.5);
  const weights: Record<string, number> = {};
  const neutral: [number, number, number] = [0, 0, 0];

  let yaw = 0;
  for (let tick = 0; tick < 15; tick++) {
    [, yaw] = gaze("speaking", tick / 100, weights, neutral);
  }
  assert.ok(yaw > 0);
  assert.ok(weights.eyeLookOutLeft > 0);
  assert.equal(weights.eyeLookOutLeft, weights.eyeLookInRight);
  assert.equal(weights.eyeLookInLeft, 0);
  assert.ok(weights.eyeLookDownLeft > 0);
  assert.equal(weights.eyeLookDownLeft, weights.eyeLookDownRight);

  for (let tick = 15; tick <= 165; tick++) {
    [, yaw] = gaze("speaking", tick / 100, weights, neutral);
  }
  assert.ok(Math.abs(yaw) < 0.005);
  assert.ok(weights.eyeLookOutLeft < 0.002);
});

test("まばたき中に眼球の視線補正を止め、口元の重みは維持する", () => {
  const gaze = createAvatarGaze(() => 0.5);
  const weights: Record<string, number> = {
    eyeBlinkLeft: 1,
    eyeBlinkRight: 1,
    jawOpen: 0.3,
  };
  for (let tick = 0; tick < 15; tick++) {
    gaze("thinking", tick / 100, weights, [0, 0, 0]);
  }
  assert.equal(weights.eyeLookOutLeft, 0);
  assert.equal(weights.eyeLookDownLeft, 0);
  assert.equal(weights.jawOpen, 0.3);
});
