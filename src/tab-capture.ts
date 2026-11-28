interface TabPlaybackConstraints extends MediaTrackConstraints {
  suppressLocalAudioPlayback: boolean;
}

interface TabCaptureController {
  setFocusBehavior(behavior: "no-focus-change"): void;
}

interface ChromeTabCaptureOptions extends DisplayMediaStreamOptions {
  audio: TabPlaybackConstraints;
  selfBrowserSurface: "exclude";
  surfaceSwitching: "exclude";
  systemAudio: "exclude";
  monitorTypeSurfaces: "exclude";
  controller?: TabCaptureController;
}

declare global {
  interface Window {
    CaptureController?: new () => TabCaptureController;
  }
}

type CaptureProblem = "not-tab" | "no-audio";

export function validateTabCapture(
  surface: string | undefined,
  audioState: MediaStreamTrackState | undefined,
): CaptureProblem | null {
  if (surface !== "browser") return "not-tab";
  return audioState === "live" ? null : "no-audio";
}

const messages: Record<CaptureProblem, string> = {
  "not-tab": "共有画面で「Chrome タブ」から ChatGPT のタブを選んでください。",
  "no-audio": "「タブの音声を共有」をオンにしてから、共有を開始してください。",
};

export function describeCaptureFailure(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case "InvalidStateError":
        return "練習室のタブを前面に出し、もう一度「タブ音声を共有」を押してください。";
      case "NotAllowedError":
        return "共有を開始できませんでした。Chrome の共有画面で選択し直してください。";
      default:
        return "タブを共有できませんでした。Chrome の権限と共有設定を確認してください。";
    }
  }
  return error instanceof Error
    ? error.message
    : "タブを共有できませんでした。";
}

export function stopTracks(stream: MediaStream): void {
  stream.getTracks().forEach((track) => track.stop());
}

export async function captureTab(): Promise<{
  stream: MediaStream;
  audio: MediaStreamTrack;
}> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error(
      "最新版の Chrome で、localhost または HTTPS から開いてください。",
    );
  }
  const controller = window.CaptureController
    ? new window.CaptureController()
    : undefined;
  controller?.setFocusBehavior("no-focus-change");
  const options: ChromeTabCaptureOptions = {
    video: {
      displaySurface: "browser",
      width: { ideal: 320 },
      frameRate: { ideal: 1 },
    },
    audio: { suppressLocalAudioPlayback: true },
    selfBrowserSurface: "exclude",
    surfaceSwitching: "exclude",
    systemAudio: "exclude",
    monitorTypeSurfaces: "exclude",
    controller,
  };
  const stream = await navigator.mediaDevices.getDisplayMedia(options);
  const [video] = stream.getVideoTracks();
  const [audio] = stream.getAudioTracks();
  const problem = validateTabCapture(
    video?.getSettings().displaySurface,
    audio?.readyState,
  );
  if (problem || !audio) {
    stopTracks(stream);
    throw new Error(messages[problem ?? "no-audio"]);
  }

  // Chrome の共有終了通知を受け取るためトラックを保持し、映像フレームを無効化する。
  video.enabled = false;
  return { stream, audio };
}
