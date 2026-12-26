import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

let decoderReady;
let registered = false;

export function registerLocalMeshoptDecoder() {
  if (registered) return;
  decoderReady ??= MeshoptDecoder.ready;
  MeshoptCompression._Default = {
    async decodeGltfBufferAsync(source, count, stride, mode, filter) {
      await decoderReady;
      return MeshoptDecoder.decodeGltfBufferAsync(count, stride, source, mode, filter);
    },
    dispose() {}
  };
  registered = true;
}

registerLocalMeshoptDecoder();
