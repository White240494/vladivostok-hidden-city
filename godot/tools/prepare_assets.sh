#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ASSET_DIR="$ROOT/assets"
CHAR_DIR="$ASSET_DIR/characters"
VEHICLE_DIR="$ASSET_DIR/vehicles"
TMP_DIR="${RUNNER_TEMP:-/tmp}/vladivostok-assets"
CHAR_URL="https://tevy.dev/models/casual-walker/v1/lod0.glb"
CAR_URL="https://cdn.3dassets.dev/assets/32494/v1/model.glb"

command -v curl >/dev/null 2>&1 || { echo "curl is required in the Godot CI image"; exit 1; }
mkdir -p "$CHAR_DIR" "$VEHICLE_DIR" "$TMP_DIR"

curl -fL --retry 3 --retry-delay 2 "$CHAR_URL" -o "$CHAR_DIR/player.glb"
curl -fL --retry 3 --retry-delay 2 "$CAR_URL" -o "$VEHICLE_DIR/hot_hatch.glb"

npm install --prefix "$ROOT" --no-save --no-audit --no-fund @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
node "$ROOT/tools/normalize_gltf.mjs" "$CHAR_DIR/player.glb" "$VEHICLE_DIR/hot_hatch.glb"

if [[ "$(head -c 4 "$CHAR_DIR/player.glb")" != "glTF" ]]; then
  echo "Character download is not a valid GLB file"
  exit 1
fi
if [[ "$(head -c 4 "$VEHICLE_DIR/hot_hatch.glb")" != "glTF" ]]; then
  echo "Vehicle download is not a valid GLB file"
  exit 1
fi

cat > "$ASSET_DIR/ASSET_SOURCES.md" <<'EOF'
# Third-party game assets

## Player character
- Source: Tevy, Casual Walker, pinned v1 LOD0.
- File: `assets/characters/player.glb`.
- 27,997 triangles, 56-bone humanoid skeleton, idle/walk/wave/look-around animations.
- License: CC0 1.0.
- Pinned model: https://tevy.dev/models/casual-walker/v1/lod0.glb
- Asset page: https://tevy.dev/models/casual-walker

## Player vehicle
- Source: 3DAssets.dev, Hot hatch, asset 32494 v1.
- File: `assets/vehicles/hot_hatch.glb`.
- Textured GLB, approximately 31.5k triangles, 8 materials, animated doors/bonnet/boot/steering/wheels.
- License: CC0 1.0 Universal.
- Asset page: https://3dassets.dev/assets/car-park-and-road-vehicle-fleet-hot-hatch-6b2d198f
- Direct model: https://cdn.3dassets.dev/assets/32494/v1/model.glb
EOF

echo "Prepared humanoid: $CHAR_DIR/player.glb ($(wc -c < "$CHAR_DIR/player.glb") bytes)"
echo "Prepared vehicle: $VEHICLE_DIR/hot_hatch.glb ($(wc -c < "$VEHICLE_DIR/hot_hatch.glb") bytes)"
