# Game-ready asset pipeline

Binary assets are fetched by `tools/prepare_assets.py` during the Windows build so the repository remains lightweight and the build is reproducible.

## Character

- KinemIQ Free Game Animations, release v1.0.
- Rigged GLB mannequin and CC0 motion set; 66-bone humanoid skeleton, 35 animations.
- Original motion source: Quaternius Universal Animation Library.
- License: CC0 1.0.
- Release: https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0

## Vehicle

- Hot hatch, Car Park and Road Vehicle Fleet, asset 32494 v1.
- Textured GLB, approximately 31.5k triangles, 8 materials, animated doors/bonnet/boot/steering/wheels.
- License: CC0 1.0 Universal.
- Asset page: https://3dassets.dev/assets/car-park-and-road-vehicle-fleet-hot-hatch-6b2d198f

The build script verifies the GLB headers and selects the rigged character file with the largest embedded animation set. Downloaded models are imported by Godot before Windows export.
