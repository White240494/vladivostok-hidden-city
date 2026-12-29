#!/usr/bin/env python3
"""Fetch pinned CC0 models and prepare them for Godot import."""
from __future__ import annotations
import json
import os
import pathlib
import struct
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSET_DIR = ROOT / "assets"
CHAR_DIR = ASSET_DIR / "characters"
VEHICLE_DIR = ASSET_DIR / "vehicles"
TMP_DIR = pathlib.Path("/tmp/vladivostok-assets")
CHAR_URL = "https://github.com/Kinemiq/free-game-animations/releases/download/v1.0/KinemIQ_Free_Animations_CC0_GLB.zip"
CAR_URL = "https://cdn.3dassets.dev/assets/32494/v1/model.glb"

def download(url: str, target: pathlib.Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(url, headers={"User-Agent": "VladivostokHiddenCity-AssetBuilder/1.0"})
    with urllib.request.urlopen(request, timeout=90) as response, target.open("wb") as output:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            output.write(chunk)
    if target.stat().st_size < 1024:
        raise RuntimeError(f"Downloaded asset is unexpectedly small: {target}")

def glb_metadata(data: bytes) -> dict:
    if len(data) < 20 or data[:4] != b"glTF":
        return {}
    version, total_length = struct.unpack_from("<II", data, 4)
    if version != 2 or total_length > len(data):
        return {}
    chunk_length, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != 0x4E4F534A or 20 + chunk_length > len(data):
        return {}
    return json.loads(data[20:20 + chunk_length].decode("utf-8").rstrip("\x00 "))

def main() -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    CHAR_DIR.mkdir(parents=True, exist_ok=True)
    VEHICLE_DIR.mkdir(parents=True, exist_ok=True)

    archive = TMP_DIR / "kinemiq-cc0-animations.zip"
    download(CHAR_URL, archive)
    candidates = []
    with zipfile.ZipFile(archive) as pack:
        for info in pack.infolist():
            if info.is_dir() or not info.filename.lower().endswith(".glb"):
                continue
            data = pack.read(info)
            meta = glb_metadata(data)
            if not meta.get("skins") or not meta.get("meshes"):
                continue
            animations = meta.get("animations", [])
            candidates.append((len(animations), len(meta.get("nodes", [])), info.filename, data))
    if not candidates:
        raise RuntimeError("The CC0 animation archive contains no rigged GLB character.")
    candidates.sort(key=lambda item: (item[0], item[1]), reverse=True)
    animation_count, _, source_name, character_data = candidates[0]
    if animation_count < 3:
        raise RuntimeError(f"Selected character has too few embedded animations: {source_name} ({animation_count})")
    (CHAR_DIR / "player.glb").write_bytes(character_data)

    car_path = VEHICLE_DIR / "hot_hatch.glb"
    download(CAR_URL, car_path)
    if glb_metadata(car_path.read_bytes()) == {}:
        raise RuntimeError("Vehicle download is not a valid glTF 2.0 binary.")

    (ASSET_DIR / "ASSET_SOURCES.md").write_text(
        "# Third-party game assets\n\n"
        "## Player character and animation set\n"
        "- Source: KinemIQ Free Game Animations, release v1.0.\n"
        "- File: `assets/characters/player.glb` (selected rigged GLB with the largest embedded animation set).\n"
        "- License: CC0 1.0. Original motion source: Quaternius Universal Animation Library; retargeted/exported by KinemIQ.\n"
        "- Release: https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0\n"
        "- Selected archive entry: " + source_name + f" ({animation_count} animations).\n\n"
        "## Player vehicle\n"
        "- Source: 3DAssets.dev, Hot hatch, asset 32494 v1.\n"
        "- File: `assets/vehicles/hot_hatch.glb`.\n"
        "- License: CC0 1.0 Universal.\n"
        "- Asset page: https://3dassets.dev/assets/car-park-and-road-vehicle-fleet-hot-hatch-6b2d198f\n"
        "- Direct model: https://cdn.3dassets.dev/assets/32494/v1/model.glb\n"
    , encoding="utf-8")
    print(f"Prepared player model: {source_name} ({animation_count} animations)")
    print(f"Prepared vehicle model: {car_path} ({car_path.stat().st_size} bytes)")

if __name__ == "__main__":
    main()
