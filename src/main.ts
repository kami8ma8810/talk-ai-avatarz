import { createFrame, type Renderer } from "@avatarz/types";
import { createAvatarGaze } from "./avatar-gaze";
import { verifyAvatarFile } from "./avatar-file";
import { ConversationState, type ConversationMode } from "./conversation";
import { scenarios } from "./scenarios";
import { captureTab, describeCaptureFailure, stopTracks } from "./tab-capture";
import type { VoiceInput } from "./voice";
import "./style.css";

const portrait = document.querySelector<HTMLDivElement>(".portrait")!;
const avatarStatus =
  document.querySelector<HTMLParagraphElement>("#avatar-status")!;
const captureButton = document.querySelector<HTMLButtonElement>("#capture")!;
const captureStatus =
  document.querySelector<HTMLParagraphElement>("#capture-status")!;
const stateLabel = document.querySelector<HTMLSpanElement>("#state")!;
const modelInput = document.querySelector<HTMLInputElement>("#model")!;
const modeButtons = [
  ...document.querySelectorAll<HTMLButtonElement>("[data-mode]"),
];
const state = new ConversationState();
const silence = createFrame();
const show3d = new URLSearchParams(location.search).get("avatar") === "3d";

const stateNames = {
  idle: "待機中",
  listening: "傾聴",
  thinking: "思考",
  speaking: "発話",
} as const;

let renderer: Renderer | undefined;
let displayedState: keyof typeof stateNames = "idle";
let voice: VoiceInput | undefined;
let stream: MediaStream | undefined;
let phase: "idle" | "picker" | "loading" | "active" = "idle";
let modelReady = false;
let avatarLoading = false;
let lastFrameTime = 0;
let animationFrame = 0;

function renderControls(): void {
  captureButton.textContent = stream ? "共有を終了" : "タブ音声を共有";
  captureButton.disabled =
    phase === "picker" || (!stream && (avatarLoading || !modelReady));
  modelInput.disabled = avatarLoading || phase !== "idle";
}

function showState(next: keyof typeof stateNames): void {
  if (displayedState === next) return;
  displayedState = next;
  stateLabel.dataset.state = next;
  stateLabel.textContent = stateNames[next];
  renderer?.setState(next);
}

function chooseMode(mode: ConversationMode): void {
  state.choose(mode);
  updateModeButtons();
}

function updateModeButtons(): void {
  for (const button of modeButtons) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.mode === state.mode),
    );
  }
}

for (const button of modeButtons) {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;
    if (
      mode === "auto" ||
      mode === "listening" ||
      mode === "thinking" ||
      mode === "speaking"
    ) {
      chooseMode(mode);
    }
  });
}

function draw(now: number): void {
  const frame = phase === "active" ? (voice?.read(now) ?? silence) : silence;
  if (phase === "active" || state.mode !== "auto") {
    const mode = state.mode;
    showState(state.update(now, frame.speaking));
    if (mode !== state.mode) updateModeButtons();
  } else {
    showState("idle");
  }
  const dt = lastFrameTime
    ? Math.min((now - lastFrameTime) / 1000, 0.05)
    : 1 / 60;
  lastFrameTime = now;
  renderer?.frame(frame, dt);
  animationFrame = requestAnimationFrame(draw);
}

async function loadAvatar(file?: File): Promise<void> {
  avatarLoading = true;
  renderControls();
  avatarStatus.textContent = "アバターを読み込んでいます";
  let fileUrl: string | undefined;
  let candidate: Renderer | undefined;
  try {
    if (file) {
      await verifyAvatarFile(file);
      fileUrl = URL.createObjectURL(file);
    }
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      file ? "選択したアバター" : "正面を向いた日本人女性のアバター",
    );
    const assetBase = `${import.meta.env.BASE_URL}avatars/`;
    if (fileUrl || show3d) {
      const { GlbRenderer } = await import("@avatarz/render/glb");
      candidate = new GlbRenderer({
        headFill: fileUrl ? 0.55 : 0.68,
        pixelRatioCap: 1.5,
        conversationMotion: createAvatarGaze(),
      });
      candidate.mount(canvas);
      await candidate.setAvatar(fileUrl ?? `${assetBase}japanese-woman.glb`);
    } else {
      const { PortraitRenderer } = await import("./portrait-renderer");
      candidate = new PortraitRenderer();
      candidate.mount(canvas);
      await candidate.setAvatar(`${assetBase}japanese-woman.jpg`);
    }
    candidate.setState(displayedState);
    renderer?.dispose();
    portrait.replaceChildren(canvas);
    renderer = candidate;
    candidate = undefined;
    avatarStatus.textContent = "";
    modelReady = true;
    if (!animationFrame) animationFrame = requestAnimationFrame(draw);
  } catch (error) {
    avatarStatus.textContent = file
      ? error instanceof Error && error.message.includes("選んでください")
        ? error.message
        : "GLB を読み込めませんでした。"
      : "既定のアバターを読み込めませんでした。再読み込みするか、GLB を選んでください。";
  } finally {
    candidate?.dispose();
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    avatarLoading = false;
    renderControls();
  }
}

modelInput.addEventListener("change", () => {
  const file = modelInput.files?.[0];
  if (file) void loadAvatar(file);
  modelInput.value = "";
});

function endSharing(message: string): void {
  const stopped = stream;
  stream = undefined;
  phase = "idle";
  if (stopped) stopTracks(stopped);
  voice?.disconnect();
  chooseMode("auto");
  showState("idle");
  captureStatus.textContent = message;
  renderControls();
}

async function startSharing(): Promise<void> {
  phase = "picker";
  captureStatus.textContent = "共有する Chrome タブを選択してください。";
  renderControls();

  let capture;
  try {
    capture = await captureTab();
  } catch (error) {
    endSharing(describeCaptureFailure(error));
    return;
  }

  stream = capture.stream;
  phase = "loading";
  renderControls();
  const onTrackEnd = () => {
    if (stream === capture.stream)
      endSharing("Chrome でタブ共有が終了しました。");
  };
  capture.stream
    .getTracks()
    .forEach((track) =>
      track.addEventListener("ended", onTrackEnd, { once: true }),
    );
  if (
    capture.stream.getTracks().some((track) => track.readyState === "ended")
  ) {
    onTrackEnd();
    return;
  }

  captureStatus.textContent =
    "Wav2ARKit を準備しています。準備ができたら ChatGPT で Live を開始してください。";
  try {
    const { VoiceInput } = await import("./voice");
    if (stream !== capture.stream) return;
    voice ??= new VoiceInput((progress) => {
      if (phase !== "loading") return;
      const percent = Math.min(100, Math.floor(progress * 100));
      if (percent < 100)
        captureStatus.textContent = `Wav2ARKit を読み込み中（${percent}%）`;
    });
    await voice.prepare();
    if (stream !== capture.stream) return;
    voice.connect(capture.audio);
    phase = "active";
    captureStatus.textContent =
      "タブ音声を共有中。Wav2ARKit が動作しています。";
  } catch {
    if (stream === capture.stream) {
      endSharing(
        "Wav2ARKit を起動できませんでした。npm run setup の完了を確認し、共有し直してください。",
      );
    }
  }
}

captureButton.addEventListener("click", () => {
  if (stream) endSharing("タブ音声の共有を終了しました。");
  else if (phase === "idle") void startSharing();
});

window.addEventListener("pagehide", () => {
  if (stream) endSharing("タブ音声の共有を終了しました。");
});

const scenarioSelect = document.querySelector<HTMLSelectElement>("#scenario")!;
const description = document.querySelector<HTMLParagraphElement>(
  "#scenario-description",
)!;
const prompt = document.querySelector<HTMLParagraphElement>("#prompt")!;
const copyStatus =
  document.querySelector<HTMLParagraphElement>("#copy-status")!;

for (const scenario of scenarios) {
  scenarioSelect.add(new Option(scenario.title));
}

function updateScenario(): void {
  const scenario = scenarios[scenarioSelect.selectedIndex];
  description.textContent = scenario.description;
  prompt.textContent = scenario.prompt;
  copyStatus.textContent = "";
}

scenarioSelect.addEventListener("change", updateScenario);
document
  .querySelector<HTMLButtonElement>("#copy")!
  .addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(prompt.textContent ?? "");
      copyStatus.textContent = "プロンプトをコピーしました。";
    } catch {
      copyStatus.textContent =
        "コピーできませんでした。「プロンプトを見る」から選択してコピーしてください。";
    }
  });

updateScenario();
void loadAvatar();
