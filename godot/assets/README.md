# Game-ready asset pipeline

Binary models are fetched by `tools/prepare_assets.sh` during the Windows build so the repository remains lightweight and the build is reproducible.

## Player character

- Tevy, Casual Walker, pinned v1 LOD0.
- 27,997 triangles, 56-bone humanoid skeleton.
- Embedded idle, walk, wave and look-around animations.
- License: CC0 1.0.
- Pinned model: https://tevy.dev/models/casual-walker/v1/lod0.glb
- Asset page: https://tevy.dev/models/casual-walker

## Player vehicle

- Hot hatch, Car Park and Road Vehicle Fleet, asset 32494 v1.
- Textured GLB, approximately 31.5k triangles, 8 materials, animated doors/bonnet/boot/steering/wheels.
- License: CC0 1.0 Universal.
- Asset page: https://3dassets.dev/assets/car-park-and-road-vehicle-fleet-hot-hatch-6b2d198f

The build script downloads pinned versions, verifies the GLB headers, and Godot imports both models before Windows export.
