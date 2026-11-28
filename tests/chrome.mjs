import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const base = process.env.APP_URL ?? "http://127.0.0.1:4178";
const fixture = await mkdtemp(join(tmpdir(), "talk-ai-avatarz-test-"));
const title = "Talk AI Avatarz local audio fixture";
const errors = [];
let browser;
try {
  const wav = join(fixture, "fixture.wav");
  execFileSync("say", [
    "-o",
    wav,
    "--file-format=WAVE",
    "--data-format=LEI16@22050",
    "Hello. It is nice to meet you. What do you like to do on your days off?",
  ]);
  const audio = await readFile(wav);
  browser = await chromium.launch({
    channel: "chrome",
    headless: process.env.HEADED !== "1",
    ignoreDefaultArgs: ["--mute-audio"],
    args: [`--auto-select-tab-capture-source-by-title=${title}`],
  });
  const context = await browser.newContext({
    viewport: { width: 1200, height: 930 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const source = await context.newPage();
  await source.route(`${base}/test-audio-source`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><link rel="icon" href="data:,"><title>${title}</title><audio controls src="/test-speech.wav"></audio>`,
    }),
  );
  await source.route(`${base}/test-speech.wav`, (route) =>
    route.fulfill({ contentType: "audio/wav", body: audio }),
  );
  await source.goto(`${base}/test-audio-source`);
  await source.evaluate(() => {
    document.querySelector("audio").loop = true;
  });

  const app = await context.newPage();
  await app.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const getLocation = gl.getUniformLocation;
    const setFloats = gl.uniform1fv;
    const morphLocations = new WeakSet();
    const jawIndex = 39; // Ananya の 15 viseme と 24 個の先行 ARKit チャンネルの次。
    window.maxJaw = 0;
    gl.getUniformLocation = function (program, name) {
      const location = getLocation.call(this, program, name);
      if (location && name.startsWith("morphTargetInfluences"))
        morphLocations.add(location);
      return location;
    };
    gl.uniform1fv = function (location, data, ...rest) {
      if (location && morphLocations.has(location)) {
        window.maxJaw = Math.max(window.maxJaw, data[jawIndex] ?? 0);
      }
      setFloats.call(this, location, data, ...rest);
    };
  });
  app.on("pageerror", (error) => errors.push(error.message));
  app.on("console", (message) => {
    if (message.type() === "error")
      errors.push(`${message.text()} (${message.location().url})`);
  });
  await app.goto(base);
  await app.evaluate(() => {
    document.addEventListener("securitypolicyviolation", (event) =>
      console.error(event.violatedDirective),
    );
  });
  const start = app.getByRole("button", {
    name: "タブ音声を共有",
    exact: true,
  });
  await app.waitForFunction(
    () => !document.querySelector("#capture").disabled,
    undefined,
    { timeout: 20000 },
  );
  if (process.env.SCREENSHOT)
    await app.screenshot({ path: process.env.SCREENSHOT, fullPage: true });
  await app.locator("#scenario").selectOption({ index: 1 });
  await app.getByRole("button", { name: "プロンプトをコピー" }).click();
  assert.match(
    await app.evaluate(() => navigator.clipboard.readText()),
    /2回目のデート/,
  );

  const model = app.waitForResponse(
    (response) =>
      response.url().endsWith("/wav2arkit_int8.onnx") &&
      response.request().method() === "GET" &&
      response.ok(),
    { timeout: 30000 },
  );
  const wasm = app.waitForResponse(
    (response) => response.url().endsWith(".wasm") && response.ok(),
    {
      timeout: 30000,
    },
  );
  await start.click();
  try {
    await Promise.all([
      model,
      wasm,
      app
        .getByText("タブ音声を共有中。Wav2ARKit が動作しています。")
        .waitFor({ timeout: 30000 }),
    ]);
  } catch (error) {
    throw new Error(
      `共有の状態: ${await app.locator("#capture-status").textContent()} / ${errors.join(" | ")}`,
      { cause: error },
    );
  }

  await app.getByRole("button", { name: "思考", exact: true }).click();
  await app.locator('#state[data-state="thinking"]').waitFor();
  await app.evaluate(() => {
    window.maxJaw = 0;
  });
  await source.evaluate(() => document.querySelector("audio").play());
  await app.bringToFront();
  await app
    .locator('#state[data-state="speaking"]')
    .waitFor({ timeout: 12000 });
  await app.waitForFunction(() => window.maxJaw > 0.08, undefined, {
    timeout: 12000,
  });
  assert.equal(
    await app
      .getByRole("button", { name: "自動", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await source.evaluate(() => document.querySelector("audio").pause());
  await app
    .locator('#state[data-state="listening"]')
    .waitFor({ timeout: 12000 });

  await app.getByRole("button", { name: "共有を終了", exact: true }).click();
  await app.getByText("タブ音声の共有を終了しました。").waitFor();
  await start.click();
  await app
    .getByText("タブ音声を共有中。Wav2ARKit が動作しています。")
    .waitFor({ timeout: 12000 });
  await source.close();
  await app
    .getByText("Chrome でタブ共有が終了しました。")
    .waitFor({ timeout: 12000 });
  assert.deepEqual(errors, []);
  console.log(
    `Chrome ${browser.version()}: 女性モデル表示、別タブ音声、Wav2ARKit の顎の変形、3 状態、共有終了と再接続を確認`,
  );
} finally {
  await browser?.close();
  await rm(fixture, { recursive: true, force: true });
}
