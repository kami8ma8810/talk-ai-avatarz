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

test("瞳を同じ方向へ動かし、顔の向きは背景を固定して変形する", () => {
  const { vertices, morphs } = buildPortraitMesh();
  const eye = morphs[portraitChannels.indexOf("gazeHorizontal")];
  const head = morphs[portraitChannels.indexOf("headHorizontal")];
  const nearIris = (x: number) =>
    vertices.findIndex(([px, py]) => px === x && py === 352);
  assert.ok(eye[nearIris(690)][0] > 7);
  assert.ok(eye[nearIris(843)][0] > 7);
  assert.equal(
    eye[vertices.findIndex(([x, y]) => x === 773 && y === 452)][0],
    0,
  );
  assert.ok(
    head[vertices.findIndex(([x, y]) => x === 773 && y === 452)][0] > 5,
  );
  assert.equal(
    head[vertices.findIndex(([x, y]) => x === 300 && y === 452)][0],
    0,
  );
});

test("まばたきは左右それぞれのまぶたを閉じる方向に動かす", () => {
  const { vertices, morphs } = buildPortraitMesh();
  const leftBlink = morphs[portraitChannels.indexOf("eyeBlinkLeft")];
  const index = (x: number, y: number) =>
    vertices.findIndex(([px, py]) => px === x && py === y);
  assert.ok(leftBlink[index(843, 340)][1] > 10);
  assert.ok(leftBlink[index(843, 364)][1] < -8);
  assert.equal(leftBlink[index(690, 340)][1], 0);
});

test("まばたきと斜めの視線を重ねても顔メッシュの三角形が裏返らない", () => {
  const { vertices, morphs, indices } = buildPortraitMesh();
  type Point = (typeof vertices)[number];
  const area = ([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point) =>
    (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

  for (const x of [-0.92, 0.92]) {
    for (const y of [-0.65, 0.65]) {
      for (const blink of [0, 0.55, 1]) {
        const weights: Partial<
          Record<(typeof portraitChannels)[number], number>
        > = {
          gazeHorizontal: x * (1 - blink),
          gazeVertical: y * (1 - blink),
          headHorizontal: x * 0.58,
          headVertical: y * 0.52,
          eyeBlinkLeft: blink,
          eyeBlinkRight: blink,
          eyeWideLeft: 0.12,
          eyeWideRight: 0.12,
          browInnerUp: 0.3,
          browDownLeft: 0.12,
          browDownRight: 0.12,
          cheekSquintLeft: 0.2,
          cheekSquintRight: 0.2,
        };
        const amounts = portraitChannels.map(
          (channel) => weights[channel] ?? 0,
        );
        const deformed = vertices.map(([vx, vy], index): Point => {
          for (const [i, amount] of amounts.entries()) {
            vx += morphs[i][index][0] * amount;
            vy += morphs[i][index][1] * amount;
          }
          return [vx, vy];
        });
        for (let i = 0; i < indices.length; i += 3) {
          const [a, b, c] = indices.slice(i, i + 3);
          assert.equal(
            Math.sign(area(deformed[a], deformed[b], deformed[c])),
            Math.sign(area(vertices[a], vertices[b], vertices[c])),
          );
        }
      }
    }
  }
});

test("顔をそらしても目・鼻・顎の間隔を保つ", () => {
  const { vertices, morphs } = buildPortraitMesh();
  const horizontal = morphs[portraitChannels.indexOf("headHorizontal")];
  const vertical = morphs[portraitChannels.indexOf("headVertical")];
  const indices = [
    [650, 352],
    [902, 352],
    [630, 452],
    [930, 452],
    [773, 315],
    [773, 591],
  ].map(([x, y]) => vertices.findIndex(([vx, vy]) => vx === x && vy === y));
  for (const direction of [-1, 1]) {
    for (let i = 0; i < indices.length; i += 2) {
      const [a, b] = indices.slice(i, i + 2);
      const [ax, ay] = vertices[a];
      const [bx, by] = vertices[b];
      const neutral = Math.hypot(ax - bx, ay - by);
      const turned = Math.hypot(
        ax - bx + direction * (horizontal[a][0] - horizontal[b][0]) * 0.54,
        ay -
          by +
          direction *
            ((horizontal[a][1] - horizontal[b][1]) * 0.54 +
              (vertical[a][1] - vertical[b][1]) * 0.34),
      );
      assert.ok(Math.abs(turned - neutral) < neutral * 0.002);
    }
  }
});

test("視線を斜めに外しても虹彩付近のテクスチャが伸び縮みしない", () => {
  const { vertices, morphs } = buildPortraitMesh();
  const horizontal = morphs[portraitChannels.indexOf("gazeHorizontal")];
  const vertical = morphs[portraitChannels.indexOf("gazeVertical")];
  const upper = vertices.findIndex(([x, y]) => x === 690 && y === 340);
  const lower = vertices.findIndex(([x, y]) => x === 690 && y === 364);
  const height = vertices[lower][1] - vertices[upper][1];
  const movedHeight = Math.hypot(
    (horizontal[lower][0] - horizontal[upper][0]) * 0.92,
    height + (vertical[lower][1] - vertical[upper][1]) * 0.65,
  );
  assert.ok(Math.abs(movedHeight - height) < height * 0.02);
});
