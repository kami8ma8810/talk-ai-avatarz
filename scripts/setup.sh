#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

avatarz_revision=54dcccf96f3d73aa58474c51c3417bae484e577c
wav_revision=48b7d27a147d4dfcce4c8225b11209ce4cd76e05
runtime_dir=public/runtime
sources_dir=.deps
avatarz_dir="$sources_dir/avatarz"
patch_digest=$(shasum -a 256 patches/avatarz.patch | cut -d ' ' -f 1)
source_version="$avatarz_revision-$patch_digest"
source_marker="$avatarz_dir/source-version"

mkdir -p "$sources_dir" "$runtime_dir"
staging_dir=$(mktemp -d "$sources_dir/setup.XXXXXX")
trap 'rm -rf "$staging_dir"' EXIT
trap 'exit 1' HUP INT TERM

download_checked() {
  curl --fail --location --silent --show-error --retry 2 --output "$2" "$1"
  printf '%s  %s\n' "$3" "$2" | shasum -a 256 --check --status
}

if [ ! -f "$source_marker" ] || [ "$(cat "$source_marker")" != "$source_version" ]; then
  git init --quiet "$staging_dir/upstream"
  git -C "$staging_dir/upstream" fetch --quiet --depth=1 https://github.com/payner35/avatarz.git "$avatarz_revision"
  mkdir -p "$avatarz_dir"
  git -C "$staging_dir/upstream" archive "$avatarz_revision" src tools/quantize.py | tar -xf - -C "$avatarz_dir"
  patch --silent --directory "$avatarz_dir" --strip 1 < patches/avatarz.patch
  printf '%s\n' "$source_version" > "$source_marker"
fi

# 前版で取得した既定モデルを退避し、ビルドに含めない。
legacy_avatar="$runtime_dir/ananya.glb"
if [ -f "$legacy_avatar" ] && printf '%s  %s\n' \
  da87409e17292434ce468113888e40e1ce2259ccfe27214a775f8b1cd58066dd "$legacy_avatar" | shasum -a 256 --check --status; then
  legacy_archive=$(mktemp -d "$sources_dir/legacy-avatar.XXXXXX")
  mv "$legacy_avatar" "$legacy_archive/ananya.glb"
fi

if [ ! -f "$runtime_dir/wav2arkit_int8.onnx" ]; then
  if ! command -v uv >/dev/null 2>&1; then
    echo "Wav2ARKit のセットアップには uv が必要です。README を参照してください。" >&2
    exit 1
  fi
  echo "公式 Wav2ARKit モデルを取得し、Avatarz のスクリプトで int8 に量子化します。"
  model_dir="$staging_dir/assets/wav2arkit"
  model_source="https://huggingface.co/myned-ai/wav2arkit_cpu/resolve/$wav_revision"
  mkdir -p "$model_dir" "$staging_dir/tools"
  download_checked "$model_source/wav2arkit_cpu.onnx" "$model_dir/wav2arkit_cpu.onnx" \
    cdecbfad3915dd20b2f0718942d0b8894b2ee11edcc5a9a9da45d29a46af2ed9
  download_checked "$model_source/wav2arkit_cpu.onnx.data" "$model_dir/wav2arkit_cpu.onnx.data" \
    c0f0364673c6e50be126b193e2b56809c16ac6bee4805aea9b8251ce53429bf8
  cp "$avatarz_dir/tools/quantize.py" "$staging_dir/tools/"
  uv run --no-project --python 3.12 --with onnx==1.23.2 --with onnxruntime==1.32.0 python "$staging_dir/tools/quantize.py"
  mv "$model_dir/wav2arkit_int8.onnx" "$runtime_dir/"
fi

# ONNX Runtime Web の JavaScript と同じ npm バージョンの WASM を同一オリジンに置く。
for suffix in mjs wasm jsep.mjs jsep.wasm; do
  cp "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.$suffix" "$runtime_dir/"
done
echo "セットアップが完了しました。npm run dev で起動できます。"
