interface GlbHeader {
  meshes?: { extras?: { targetNames?: string[] } }[];
}

function containsExternalUri(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(
    ([key, child]) =>
      (key === "uri" &&
        typeof child === "string" &&
        !child.startsWith("data:")) ||
      containsExternalUri(child),
  );
}

export async function verifyAvatarFile(file: File): Promise<void> {
  const header = new DataView(await file.slice(0, 20).arrayBuffer());
  if (
    header.byteLength !== 20 ||
    header.getUint32(0, true) !== 0x46546c67 ||
    header.getUint32(4, true) !== 2 ||
    header.getUint32(8, true) !== file.size ||
    header.getUint32(16, true) !== 0x4e4f534a
  ) {
    throw new Error("glTF 2.0 の GLB ファイルを選んでください。");
  }

  const jsonEnd = 20 + header.getUint32(12, true);
  if (jsonEnd > file.size) throw new Error("GLB ファイルが壊れています。");
  let model: GlbHeader;
  try {
    model = JSON.parse(await file.slice(20, jsonEnd).text());
  } catch {
    throw new Error("GLB ファイルが壊れています。");
  }
  if (containsExternalUri(model)) {
    throw new Error(
      "画像とメッシュを埋め込んだ GLB ファイルを選んでください。",
    );
  }
  if (
    !model?.meshes?.some((mesh) =>
      mesh.extras?.targetNames?.includes("jawOpen"),
    )
  ) {
    throw new Error("ARKit の jawOpen を含む GLB ファイルを選んでください。");
  }
}
