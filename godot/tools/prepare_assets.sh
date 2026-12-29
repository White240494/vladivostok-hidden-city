#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ASSET_DIR="$ROOT/assets"
CHAR_DIR="$ASSET_DIR/characters"
VEHICLE_DIR="$ASSET_DIR/vehicles"
TMP_DIR="${RUNNER_TEMP:-/tmp}/vladivostok-assets"
CHAR_URL="https://github.com/Kinemiq/free-game-animations/releases/download/v1.0/KinemIQ_Free_Animations_CC0_GLB.zip"
CAR_URL="https://cdn.3dassets.dev/assets/32494/v1/model.glb"

command -v curl >/dev/null 2>&1 || { echo "curl is required in the Godot CI image"; exit 1; }
command -v unzip >/dev/null 2>&1 || { echo "unzip is required in the Godot CI image"; exit 1; }
mkdir -p "$CHAR_DIR" "$VEHICLE_DIR" "$TMP_DIR"

curl -fL --retry 3 --retry-delay 2 "$CHAR_URL" -o "$TMP_DIR/kinemiq-cc0-animations.zip"
unzip -q -o "$TMP_DIR/kinemiq-cc0-animations.zip" -d "$TMP_DIR/character-pack"
echo "KinemIQ GLB archive entries:"
unzip -Z1 "$TMP_DIR/kinemiq-cc0-animations.zip" | grep -i "\\.glb$" | head -n 80 || true

CHARACTER="$(find "$TMP_DIR/character-pack" -type f -iname '*mannequin*.glb' -print -quit)"
if [[ -z "$CHARACTER" ]]; then
  CHARACTER="$(find "$TMP_DIR/character-pack" -type f -iname '*.glb' -printf '%s %p\n' | sort -nr | head -n1 | cut -d' ' -f2-)"
fi
if [[ -z "$CHARACTER" ]]; then
  echo "No GLB model found in KinemIQ CC0 archive. Archive contents:"
  unzip -Z1 "$TMP_DIR/kinemiq-cc0-animations.zip"
  exit 1
fi
cp "$CHARACTER" "$CHAR_DIR/player.glb"

curl -fL --retry 3 --retry-delay 2 "$CAR_URL" -o "$VEHICLE_DIR/hot_hatch.glb"
if [[ "$(head -c 4 "$VEHICLE_DIR/hot_hatch.glb")" != "glTF" ]]; then
  echo "Vehicle download is not a valid GLB file"
  exit 1
fi
if [[ "$(head -c 4 "$CHAR_DIR/player.glb")" != "glTF" ]]; then
  echo "Character download is not a valid GLB file: $CHARACTER"
  exit 1
fi

cat > "$ASSET_DIR/ASSET_SOURCES.md" <<'EOF'
# Third-party game assets

## Player character and animation set
- Source: KinemIQ Free Game Animations, release v1.0.
- File: `assets/characters/player.glb`.
- License: CC0 1.0. Original motion source: Quaternius Universal Animation Library; retargeted/exported by KinemIQ.
- Release: https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0

## Player vehicle
- Source: 3DAssets.dev, Hot hatch, asset 32494 v1.
- File: `assets/vehicles/hot_hatch.glb`.
- License: CC0 1.0 Universal.
- Asset page: https://3dassets.dev/assets/car-park-and-road-vehicle-fleet-hot-hatch-6b2d198f
- Direct model: https://cdn.3dassets.dev/assets/32494/v1/model.glb
EOF

echo "Prepared humanoid: $CHARACTER"
echo "Prepared vehicle: $VEHICLE_DIR/hot_hatch.glb"
