import { Wav2ArkitExtractor } from "@avatarz/extract/wav2arkit";
import { createFrame } from "@avatarz/types";

const runtime = new URL(`${import.meta.env.BASE_URL}runtime/`, location.href);

export class VoiceInput {
  private readonly context = new AudioContext();
  private readonly bus = this.context.createGain();
  private readonly silence = createFrame();
  private readonly extractor: Wav2ArkitExtractor;
  private modelReady?: Promise<void>;
  private capture?: { source: MediaStreamAudioSourceNode; delay: DelayNode };
  private lastDelayUpdate = 0;

  constructor(onProgress: (progress: number) => void) {
    this.extractor = new Wav2ArkitExtractor({
      modelBaseUrl: runtime,
      ortWasmUrl: runtime,
      onProgress,
    });
  }

  async prepare(): Promise<void> {
    await this.context.resume();
    this.modelReady ??= this.extractor
      .start(this.bus, this.context)
      .catch((error: Error) => {
        this.extractor.stop();
        this.modelReady = undefined;
        throw error;
      });
    await this.modelReady;
  }

  connect(track: MediaStreamTrack): void {
    this.extractor.reset();
    const source = this.context.createMediaStreamSource(
      new MediaStream([track]),
    );
    const delay = this.context.createDelay(1);
    delay.delayTime.value = this.extractor.latencyMs / 1000;
    source.connect(this.bus);
    source.connect(delay).connect(this.context.destination);
    this.capture = { source, delay };
  }

  disconnect(): void {
    this.capture?.source.disconnect();
    this.capture?.delay.disconnect();
    this.capture = undefined;
    this.extractor.reset();
  }

  read(now: number) {
    if (!this.capture) return this.silence;
    const { delay } = this.capture;
    this.extractor.sync(delay.delayTime.value, this.context.outputLatency);
    const frame = this.extractor.read();

    if (now - this.lastDelayUpdate >= 1000) {
      const current = delay.delayTime.value;
      const needed = this.extractor.latencyMs / 1000;
      if (
        needed > current + 0.03 ||
        (!frame.speaking && needed < current - 0.05)
      ) {
        delay.delayTime.setTargetAtTime(needed, this.context.currentTime, 0.02);
      }
      this.lastDelayUpdate = now;
    }
    return frame;
  }
}
