import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';

const flakeMaps = new WeakMap();
const FLAKE_SIZE = 128;

function makeFlakeNormalMap(scene) {
  let maps = flakeMaps.get(scene);
  if (maps?.normal && !maps.normal.isDisposed) return maps.normal;

  // Sparse, sub-pixel normal facets. Mipmaps soften the pattern at distance;
  // the clearcoat BRDF supplies the view-dependent Fresnel sparkle response.
  const pixels = new Uint8Array(FLAKE_SIZE * FLAKE_SIZE * 3);
  for (let i = 0; i < pixels.length; i += 3) {
    pixels[i] = 128; pixels[i + 1] = 128; pixels[i + 2] = 255;
  }
  let seed = 0x51a7;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  for (let i = 0; i < 470; i++) {
    const x = Math.floor(random() * FLAKE_SIZE), y = Math.floor(random() * FLAKE_SIZE);
    const angle = random() * Math.PI * 2, tilt = 0.12 + random() * 0.23;
    const px = (y * FLAKE_SIZE + x) * 3;
    pixels[px] = Math.round(128 + Math.cos(angle) * tilt * 255);
    pixels[px + 1] = Math.round(128 + Math.sin(angle) * tilt * 255);
  }
  const texture = RawTexture.CreateRGBTexture(pixels, FLAKE_SIZE, FLAKE_SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.name = 'Speedy Lantern microflake clearcoat normals';
  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;
  maps ||= {};
  maps.normal = texture;
  flakeMaps.set(scene, maps);
  return texture;
}

function makeClearcoatMask(scene) {
  let maps = flakeMaps.get(scene);
  if (maps?.coat && !maps.coat.isDisposed) return maps.coat;
  const pixels = new Uint8Array(FLAKE_SIZE * FLAKE_SIZE * 3);
  let seed = 0xc04a7;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  for (let i = 0; i < pixels.length; i += 3) {
    // R is clearcoat strength; G is roughness. Both stay deliberately soft.
    pixels[i] = 184 + Math.round(random() * 22);
    pixels[i + 1] = 72 + Math.round(random() * 20);
    pixels[i + 2] = 255;
  }
  for (let i = 0; i < 470; i++) {
    const x = Math.floor(random() * FLAKE_SIZE), y = Math.floor(random() * FLAKE_SIZE);
    const px = (y * FLAKE_SIZE + x) * 3;
    pixels[px] = 218 + Math.round(random() * 28);
    pixels[px + 1] = 46 + Math.round(random() * 24);
  }
  const texture = RawTexture.CreateRGBTexture(pixels, FLAKE_SIZE, FLAKE_SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.name = 'Speedy Lantern clearcoat and roughness mask';
  texture.wrapU = Texture.WRAP_ADDRESSMODE; texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;
  maps ||= {};
  maps.coat = texture;
  flakeMaps.set(scene, maps);
  return texture;
}

/** Configure the authored body paint only. Decals and sponsor materials stay independent. */
export function configurePaintMaterial(material, scene) {
  if (!material || !scene || !material.clearCoat) return false;
  material.clearCoat.isEnabled = true;
  material.clearCoat.intensity = 0.82;
  material.clearCoat.roughness = 0.2;
  material.clearCoat.texture = makeClearcoatMask(scene);
  material.clearCoat.useRoughnessFromMainTexture = true;
  material.clearCoat.bumpTexture = makeFlakeNormalMap(scene);
  material.clearCoat.bumpTexture.level = 0.14;
  material.clearCoat.remapF0OnInterfaceChange = true;
  material.metallic = Math.max(material.metallic ?? 0, 0.68);
  material.roughness = Math.min(material.roughness ?? 0.34, 0.3);
  return true;
}

export function applyPaint(nodes, hex, scene) {
  const paint = typeof hex === 'string' && /^#[\da-f]{6}$/i.test(hex) ? Color3.FromHexString(hex) : null;
  for (const node of nodes) {
    const material = node.material;
    if (!material || !/paint/i.test(material.name)) continue;
    configurePaintMaterial(material, scene);
    if (paint) {
      if (material.albedoColor) material.albedoColor = paint.clone();
      if (material.diffuseColor) material.diffuseColor = paint.clone();
    }
  }
}
