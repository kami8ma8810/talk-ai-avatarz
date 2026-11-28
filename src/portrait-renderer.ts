import { Life } from "@avatarz/life/index";
import {
  type HeadState,
  type Renderer,
  type VisemeFrame,
} from "@avatarz/types";
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  WebGLRenderer,
} from "three";
import { PortraitGaze } from "./portrait-gaze";
import {
  buildMouthInterior,
  buildPortraitMesh,
  portraitChannels,
  portraitHeight,
  portraitWidth,
} from "./portrait-mesh";

type Point = [number, number];
type PortraitMesh = Mesh<BufferGeometry, MeshBasicMaterial>;

function createGeometry(
  vertices: Point[],
  indices: number[],
  morphs: Point[][],
): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = vertices.flatMap(([x, y]) => [x, portraitHeight - y, 0]);
  const uv = vertices.flatMap(([x, y]) => [
    x / portraitWidth,
    1 - y / portraitHeight,
  ]);
  geometry.setIndex(indices);
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = morphs.map(
    (morph) =>
      new Float32BufferAttribute(
        morph.flatMap(([dx, dy]) => [dx, -dy, 0]),
        3,
      ),
  );
  return geometry;
}

export class PortraitRenderer implements Renderer {
  readonly name = "portrait";
  private readonly life = new Life();
  private readonly gaze = new PortraitGaze();
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(0, 1, 1, 0, 0.1, 12);
  private readonly meshes: PortraitMesh[] = [];
  private texture?: Texture;
  private webgl?: WebGLRenderer;
  private canvas?: HTMLCanvasElement;
  private width = 0;
  private height = 0;

  mount(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.camera.position.set(0, 0, 4);
    this.webgl = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.webgl.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  }

  async setAvatar(url: string): Promise<void> {
    this.texture = await new TextureLoader().loadAsync(url);
    this.texture.colorSpace = SRGBColorSpace;
    const shape = buildPortraitMesh();
    const face = new Mesh(
      createGeometry(shape.vertices, shape.indices, shape.morphs),
      new MeshBasicMaterial({
        map: this.texture,
        side: DoubleSide,
        toneMapped: false,
      }),
    );

    const inside = buildMouthInterior(shape);
    const geometry = createGeometry(
      inside.vertices,
      inside.indices,
      inside.morphs,
    );
    const colors = inside.colorBands.flatMap((hex) =>
      shape.mouthPairs.flatMap((_, col) => {
        const center = Math.sin(
          (Math.PI * col) / (shape.mouthPairs.length - 1),
        );
        return new Color("#392324").lerp(new Color(hex), center).toArray();
      }),
    );
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const mouth = new Mesh(
      geometry,
      new MeshBasicMaterial({
        side: DoubleSide,
        toneMapped: false,
        vertexColors: true,
      }),
    );
    mouth.position.z = -1;
    this.meshes.push(face, mouth);
    this.scene.add(face, mouth);
  }

  setState(state: HeadState): void {
    this.life.setState(state);
  }

  frame(frame: VisemeFrame, dt: number): void {
    const { canvas, webgl } = this;
    if (!canvas || !webgl) return;
    this.life.frame(frame, dt);
    this.gaze.update(this.life.state, this.life.t);
    const { eyeX, eyeY, headX, headY } = this.gaze.pose;
    const eyesOpen =
      1 -
      Math.max(
        this.life.weights.eyeBlinkLeft ?? 0,
        this.life.weights.eyeBlinkRight ?? 0,
      );
    const weights = this.life.weights;
    weights.cheekSquintLeft = Math.max(
      weights.cheekSquintLeft ?? 0,
      (weights.mouthSmileLeft ?? 0) * 0.52,
    );
    weights.cheekSquintRight = Math.max(
      weights.cheekSquintRight ?? 0,
      (weights.mouthSmileRight ?? 0) * 0.52,
    );
    weights.gazeHorizontal = eyeX * eyesOpen;
    weights.gazeVertical = eyeY * eyesOpen;
    weights.headHorizontal = headX;
    weights.headVertical = headY;
    for (const mesh of this.meshes) {
      const influences = mesh.morphTargetInfluences!;
      portraitChannels.forEach((channel, index) => {
        const weight = weights[channel] ?? 0;
        influences[index] =
          channel === "jawOpen" ? Math.max(0, weight - 0.02) : weight;
      });
    }

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      const scale = Math.max(width / portraitWidth, height / portraitHeight);
      const halfWidth = width / (2 * scale);
      const halfHeight = height / (2 * scale);
      this.camera.left = portraitWidth / 2 - halfWidth;
      this.camera.right = portraitWidth / 2 + halfWidth;
      this.camera.bottom = portraitHeight / 2 - halfHeight;
      this.camera.top = portraitHeight / 2 + halfHeight;
      this.camera.updateProjectionMatrix();
      webgl.setSize(width, height, false);
    }
    webgl.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.texture?.dispose();
    this.webgl?.dispose();
  }
}
