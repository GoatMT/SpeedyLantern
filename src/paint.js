import { Color3 } from '@babylonjs/core/Maths/math.color.js';
export function applyPaint(nodes, hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
  const color = Color3.FromHexString(hex);
  for (const node of nodes) {
    const mat = node.material;
    if (!mat || !/paint/i.test(mat.name)) continue;
    if (mat.albedoColor) mat.albedoColor = color.clone();
    if (mat.diffuseColor) mat.diffuseColor = color.clone();
    // GLB paint uses Babylon PBR materials. Keep the base coat glossy and add
    // a restrained clear coat where that shader feature is available.
    if (typeof mat.roughness === 'number') mat.roughness = Math.min(mat.roughness, 0.32);
    if (mat.clearCoat && 'isEnabled' in mat.clearCoat) {
      mat.clearCoat.isEnabled = true;
      mat.clearCoat.intensity = 0.52;
      mat.clearCoat.roughness = 0.24;
    }
  }
}
