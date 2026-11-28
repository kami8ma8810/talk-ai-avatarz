import assert from "node:assert/strict";
import test from "node:test";
import { PortraitGaze } from "../src/portrait-gaze.ts";

function advance(
  gaze: PortraitGaze,
  state: Parameters<PortraitGaze["update"]>[0],
  from: number,
  to: number,
) {
  for (let time = from; time <= to; time++) gaze.update(state, time / 100);
}

test("傾聴中は正面を見たあと、短く視線を外して戻る", () => {
  const gaze = new PortraitGaze(() => 0.5);
  advance(gaze, "listening", 0, 200);
  assert.equal(gaze.pose.eyeX, 0);
  advance(gaze, "listening", 201, 325);
  assert.ok(Math.abs(gaze.pose.eyeX) > 0.5);
  advance(gaze, "listening", 326, 465);
  assert.ok(Math.abs(gaze.pose.eyeX) < 0.03);
});

test("発話の開始時は目が先に動き、顔が遅れて動いたあと正面に戻る", () => {
  const gaze = new PortraitGaze(() => 0.5);
  advance(gaze, "listening", 0, 100);
  advance(gaze, "speaking", 101, 115);
  assert.ok(Math.abs(gaze.pose.eyeX) > 2 * Math.abs(gaze.pose.headX));
  assert.ok(Math.abs(gaze.pose.headX) > 0.05);
  advance(gaze, "speaking", 116, 210);
  assert.ok(Math.abs(gaze.pose.eyeX) < 0.05);
});

test("短い発話の途切れを、毎回新しい発話の開始として扱わない", () => {
  const gaze = new PortraitGaze(() => 0.5);
  advance(gaze, "speaking", 0, 140);
  advance(gaze, "listening", 141, 160);
  advance(gaze, "speaking", 161, 181);
  assert.ok(Math.abs(gaze.pose.eyeX) < 0.05);
});

test("思考時は上下の動きを含む視線を外し、傾聴に戻ると正面を向く", () => {
  const gaze = new PortraitGaze(() => 0.5);
  advance(gaze, "thinking", 0, 65);
  assert.ok(Math.abs(gaze.pose.eyeX) > 0.5);
  assert.ok(Math.abs(gaze.pose.eyeY) > 0.2);
  advance(gaze, "listening", 66, 130);
  assert.ok(Math.abs(gaze.pose.eyeX) < 0.03);
  assert.ok(Math.abs(gaze.pose.headX) < 0.1);
});
