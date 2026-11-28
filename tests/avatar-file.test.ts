import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { verifyAvatarFile } from "../src/avatar-file.ts";

test("比較用の3Dアバターは首ボーンと顔のターゲットを持つ自己完結型GLB", async () => {
  const bytes = await readFile(
    new URL("../public/avatars/japanese-woman.glb", import.meta.url),
  );
  const avatar = new File([Uint8Array.from(bytes)], "japanese-woman.glb");
  await verifyAvatarFile(avatar);
  const doc = JSON.parse(
    bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString(),
  );
  const names = new Set(
    doc.meshes.flatMap(
      (mesh: { extras?: { targetNames?: string[] } }) =>
        mesh.extras?.targetNames ?? [],
    ),
  );
  for (const name of [
    "jawOpen",
    "eyeBlinkLeft",
    "eyeBlinkRight",
    "eyeLookOutLeft",
    "eyeLookInRight",
    "mouthFunnel",
  ]) {
    assert.ok(names.has(name), name);
  }

  const neck = doc.nodes.findIndex(
    (node: { name?: string }) => node.name === "mixamorig:Neck",
  );
  assert.ok(neck >= 0);
  assert.ok(
    doc.skins.some((skin: { joints: number[] }) => skin.joints.includes(neck)),
  );
});
