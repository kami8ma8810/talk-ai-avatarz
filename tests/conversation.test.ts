import assert from "node:assert/strict";
import test from "node:test";
import { ConversationState } from "../src/conversation.ts";

test("開始直後は傾聴し、音声に合わせて発話へ遷移する", () => {
  const state = new ConversationState();
  assert.equal(state.update(0, false), "listening");
  assert.equal(state.update(50, true), "speaking");
});

test("短い発話の途切れを吸収し、無音が続くと傾聴に戻る", () => {
  const state = new ConversationState();
  state.update(20, true);
  assert.equal(state.update(219, false), "speaking");
  assert.equal(state.update(240, false), "listening");
});

test("手動の思考は次の発話まで有効", () => {
  const state = new ConversationState();
  state.choose("thinking");
  assert.equal(state.update(500, false), "thinking");
  assert.equal(state.update(600, true), "speaking");
  assert.equal(state.update(850, false), "listening");
});

test("手動で傾聴・発話・自動へ切り替えられる", () => {
  const state = new ConversationState();
  state.choose("speaking");
  assert.equal(state.update(0, false), "speaking");
  state.choose("listening");
  assert.equal(state.update(100, false), "listening");
  state.choose("auto");
  assert.equal(state.update(200, true), "speaking");
});
