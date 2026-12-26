import { Color3 } from '@babylonjs/core/Maths/math.color.js';
export function applyPaint(nodes, hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
  const color = Color3.FromHexString(hex);
  for (const node of nodes) {
    const mat = node.material;
    if (!mat || !/paint/i.test(mat.name)) continue;
    if (mat.albedoColor) mat.albedoColor = color.clone();
    if (mat.diffuseColor) mat.diffuseColor = color.clone();
  }
}
