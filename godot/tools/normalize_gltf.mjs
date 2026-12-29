import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

for (const path of process.argv.slice(2)) {
  console.log(`Normalizing GLB for Godot: ${path}`);
  const document = await io.read(path);
  await document.transform(dequantize());
  await io.write(path, document);
  console.log(`Ready: ${path}`);
}
