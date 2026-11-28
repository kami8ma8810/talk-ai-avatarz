export type ConversationMode = "auto" | "listening" | "thinking" | "speaking";
type State = Exclude<ConversationMode, "auto">;

const speechHoldMs = 220;

export class ConversationState {
  mode: ConversationMode = "auto";
  private lastSpeech = -Infinity;

  choose(mode: ConversationMode): void {
    this.mode = mode;
    this.lastSpeech = -Infinity;
  }

  update(now: number, speaking: boolean): State {
    if (speaking) {
      this.lastSpeech = now;
      if (this.mode === "thinking") this.mode = "auto";
    }

    if (this.mode !== "auto") return this.mode;
    return now - this.lastSpeech < speechHoldMs ? "speaking" : "listening";
  }
}
