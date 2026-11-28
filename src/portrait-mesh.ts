export const portraitWidth = 1536;
export const portraitHeight = 1024;

export const portraitChannels = [
  "jawOpen",
  "mouthFunnel",
  "mouthPucker",
  "mouthClose",
  "mouthStretchLeft",
  "mouthStretchRight",
  "mouthSmileLeft",
  "mouthSmileRight",
  "mouthUpperUpLeft",
  "mouthUpperUpRight",
  "mouthLowerDownLeft",
  "mouthLowerDownRight",
  "eyeBlinkLeft",
  "eyeBlinkRight",
  "browInnerUp",
  "browOuterUpLeft",
  "browOuterUpRight",
  "browDownLeft",
  "browDownRight",
  "eyeWideLeft",
  "eyeWideRight",
  "cheekSquintLeft",
  "cheekSquintRight",
  "gazeHorizontal",
  "gazeVertical",
  "headHorizontal",
  "headVertical",
] as const;

type Point = [x: number, y: number];
type Channel = (typeof portraitChannels)[number];
type Seam = "upper" | "lower";

const columns = [
  0, 300, 510, 590, 630, 650, 670, 690, 705, 711, 722, 734, 748, 760, 773, 786,
  798, 810, 823, 834, 843, 850, 863, 882, 902, 930, 986, 1100, 1250, 1536,
];
const lipLine = [
  [711, 526],
  [722, 528],
  [734, 529],
  [748, 531],
  [760, 532],
  [773, 532],
  [786, 531],
  [798, 531],
  [810, 529],
  [823, 526],
  [834, 523],
  [843, 521],
] as const;
const rowsAbove = [
  0, 210, 270, 295, 315, 330, 340, 352, 364, 380, 398, 452, 484, 503, 514,
];
const rowsBelow = [542, 552, 569, 591, 623, 673, 737, 875, 1024];

function influence(distance: number, radius: number): number {
  const fraction = Math.max(0, 1 - (distance / radius) ** 2);
  return fraction * fraction;
}

function shift(channel: Channel, x: number, y: number, seam: Seam): Point {
  const lip = influence(x - 777, 67);
  const lipY = influence(y - 529, 43);
  const mouth = lip * lipY;
  const side = channel.endsWith("Left") ? x >= 773 : x <= 773;
  const lower = seam === "lower";
  const corners = influence(Math.abs(x - 777) - 61, 47) * lipY;
  const eyeX = x >= 773 ? 843 : 697;
  const eyelid =
    influence(Math.max(0, Math.abs(x - eyeX) - 15), 34) *
    influence(Math.max(0, Math.abs(y - 352) - 17), 32);

  switch (channel) {
    case "jawOpen":
      return [0, lower ? 68 * lip * influence(y - 531, 132) : -13 * mouth];
    case "mouthClose":
      return [0, lower ? -13 * mouth : 4 * mouth];
    case "mouthFunnel":
    case "mouthPucker":
      return [(777 - x) * 0.42 * corners, lower ? 14 * mouth : -7 * mouth];
    case "mouthStretchLeft":
    case "mouthStretchRight":
      return [side ? Math.sign(x - 777) * 24 * corners : 0, 0];
    case "mouthSmileLeft":
    case "mouthSmileRight":
      return side ? [Math.sign(x - 777) * 10 * corners, -17 * corners] : [0, 0];
    case "mouthUpperUpLeft":
    case "mouthUpperUpRight":
      return [0, !lower && side ? -24 * mouth : 0];
    case "mouthLowerDownLeft":
    case "mouthLowerDownRight":
      return [0, lower && side ? 22 * mouth : 0];
    case "eyeBlinkLeft":
    case "eyeBlinkRight":
      return [0, side ? (354 - y) * 0.88 * eyelid : 0];
    case "eyeWideLeft":
    case "eyeWideRight":
      return [0, side ? (y - 352) * 0.4 * eyelid : 0];
    case "gazeHorizontal":
    case "gazeVertical": {
      // 虹彩付近を同じ量だけ移動し、まぶたの外側で変位を減らす。
      const eye =
        influence(Math.max(0, Math.abs(x - eyeX) - 12), 30) *
        influence(Math.max(0, Math.abs(y - 352) - 13), 21);
      return channel === "gazeHorizontal" ? [9 * eye, 0] : [0, 6 * eye];
    }
    case "headHorizontal":
    case "headVertical": {
      // 顔の内側は首元を中心に一緒に傾け、髪の外側と背景の間で変位を減らす。
      const head =
        influence(Math.max(0, Math.abs(x - 773) - 175), 145) *
        influence(Math.max(0, Math.abs(y - 380) - 245), 185);
      return channel === "headHorizontal"
        ? [(625 - y) * 0.052 * head, (x - 773) * 0.052 * head]
        : [0, 14 * head];
    }
    case "cheekSquintLeft":
    case "cheekSquintRight": {
      const cheekX = channel === "cheekSquintLeft" ? 875 : 675;
      return [0, -23 * influence(x - cheekX, 79) * influence(y - 419, 70)];
    }
    case "browDownLeft":
    case "browDownRight": {
      const browX = channel === "browDownLeft" ? 813 : 727;
      return [0, 17 * influence(x - browX, 67) * influence(y - 307, 33)];
    }
    case "browInnerUp":
      return [0, -20 * influence(x - 774, 116) * influence(y - 305, 34)];
    case "browOuterUpLeft":
    case "browOuterUpRight": {
      const browX = channel === "browOuterUpLeft" ? 863 : 680;
      return [0, -12 * influence(x - browX, 63) * influence(y - 302, 38)];
    }
  }
}

function gridIndices(width: number, height: number): number[] {
  const indices: number[] = [];
  for (let row = 0; row < height - 1; row++) {
    for (let col = 0; col < width - 1; col++) {
      const a = row * width + col;
      const b = a + 1;
      const c = a + width;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return indices;
}

export function buildPortraitMesh() {
  const vertices: Point[] = [];
  const seams: Seam[] = [];

  for (const [rows, seam] of [
    [rowsAbove, "upper"],
    [rowsBelow, "lower"],
  ] as const) {
    const seamRow = columns.map(
      (x) => lipLine.find(([lipX]) => lipX === x)?.[1] ?? (x < 711 ? 526 : 521),
    );
    const grid = rows.map((y) => columns.map((x): Point => [x, y]));
    const split = columns.map((x, i): Point => [x, seamRow[i]]);
    const layer = seam === "upper" ? [...grid, split] : [split, ...grid];
    for (const row of layer) {
      vertices.push(...row);
      seams.push(...row.map(() => seam));
    }
  }

  const lowerOffset = (rowsAbove.length + 1) * columns.length;
  const mouthPairs = lipLine.map(([x]): [number, number] => {
    const col = columns.indexOf(x);
    return [lowerOffset - columns.length + col, lowerOffset + col];
  });

  const morphs = portraitChannels.map((channel) =>
    vertices.map(([x, y], index) => shift(channel, x, y, seams[index])),
  );

  // 口角より外側では上下の境界を一致させ、背景や頬に隙間を作らない。
  const mouthEdges = [lipLine[0][0], lipLine.at(-1)![0]];
  for (let col = 0; col < columns.length; col++) {
    if (columns[col] <= mouthEdges[0] || columns[col] >= mouthEdges[1]) {
      for (const morph of morphs) {
        morph[lowerOffset + col] = morph[lowerOffset - columns.length + col];
      }
    }
  }

  return {
    vertices,
    morphs,
    mouthPairs,
    indices: [
      ...gridIndices(columns.length, rowsAbove.length + 1),
      ...gridIndices(columns.length, rowsBelow.length + 1).map(
        (index) => index + lowerOffset,
      ),
    ],
  };
}

export function buildMouthInterior(mesh: ReturnType<typeof buildPortraitMesh>) {
  const bands = [0, 0.19, 0.24, 0.3, 0.75, 1];
  const mix = ([ax, ay]: Point, [bx, by]: Point, factor: number): Point => [
    ax + (bx - ax) * factor,
    ay + (by - ay) * factor,
  ];
  const interpolate = (points: Point[]) =>
    bands.flatMap((level) =>
      mesh.mouthPairs.map(([upper, lower]) =>
        mix(points[upper], points[lower], level),
      ),
    );

  return {
    vertices: interpolate(mesh.vertices),
    morphs: mesh.morphs.map(interpolate),
    indices: gridIndices(mesh.mouthPairs.length, bands.length),
    colorBands: [
      "#543433",
      "#ad9283",
      "#bea799",
      "#402728",
      "#231519",
      "#764f50",
    ],
  };
}
