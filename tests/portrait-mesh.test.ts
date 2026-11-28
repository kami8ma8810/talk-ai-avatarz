import assert from "node:assert/strict";
import test from "node:test";
import { buildPortraitMesh, portraitChannels } from "../src/portrait-mesh.ts";

test("閉じた唇が一致し、jawOpen は中央を開いて口角を固定する", () => {
  const mesh = buildPortraitMesh();
  const jaw = mesh.morphs[portraitChannels.indexOf("jawOpen")];
  for (const [upper, lower] of mesh.mouthPairs) {
    assert.deepEqual(mesh.vertices[upper], mesh.vertices[lower]);
  }
  const center = mesh.mouthPairs.find(
    ([upper]) => mesh.vertices[upper][0] === 773,
  );
  assert.ok(center);
  const [upper, lower] = center;
  assert.ok(jaw[upper][1] < 0);
  assert.ok(jaw[lower][1] > 0);
  for (const [top, bottom] of [mesh.mouthPairs[0], mesh.mouthPairs.at(-1)!]) {
    assert.equal(jaw[top][1], jaw[bottom][1]);
  }
});

test("表情を変えても画像の四隅が固定される", () => {
  const { vertices, morphs } = buildPortraitMesh();
  for (const [index, [x, y]] of vertices.entries()) {
    if ((x === 0 || x === 1536) && (y === 0 || y === 1024)) {
      assert.ok(
        morphs.every((morph) => morph[index].every((delta) => delta === 0)),
      );
    }
  }
});
