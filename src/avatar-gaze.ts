import type { GlbConversationMotion } from "@avatarz/render/glb";
import { PortraitGaze } from "./portrait-gaze.ts";

const degrees = Math.PI / 180;

/** Avatarz の表情に、目が先に動く会話中の視線と首の回転を重ねる。 */
export function createAvatarGaze(random?: () => number): GlbConversationMotion {
  const gaze = new PortraitGaze(random);
  return (state, seconds, weights, naturalPose) => {
    gaze.update(state, seconds);
    const { eyeX, eyeY, headX, headY } = gaze.pose;
    const eyesOpen =
      1 - Math.max(weights.eyeBlinkLeft ?? 0, weights.eyeBlinkRight ?? 0);
    const horizontal = (eyeX - headX * 0.42) * eyesOpen * 0.55;
    const vertical = (eyeY - headY * 0.42) * eyesOpen * 0.5;
    const left = Math.max(0, -horizontal);
    const right = Math.max(0, horizontal);

    weights.eyeLookOutLeft = weights.eyeLookInRight = right;
    weights.eyeLookInLeft = weights.eyeLookOutRight = left;
    weights.eyeLookUpLeft = weights.eyeLookUpRight = Math.max(0, -vertical);
    weights.eyeLookDownLeft = weights.eyeLookDownRight = Math.max(0, vertical);

    const [pitch, yaw, roll] = naturalPose;
    return [
      pitch * 0.35 + headY * 11 * degrees,
      yaw * 0.25 + headX * 15 * degrees,
      roll * 0.5,
    ];
  };
}
