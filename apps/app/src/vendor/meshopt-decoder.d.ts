import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Entpackt das 3D-Modell in reinem JavaScript. Der schnellere Decoder braucht WebAssembly, das die Content-Security-Policy nicht erlaubt. */
export const MeshoptDecoder: Parameters<GLTFLoader['setMeshoptDecoder']>[0];
