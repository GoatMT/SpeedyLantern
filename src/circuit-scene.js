import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import { getCircuit, circuitPoint, nearestCircuit, ROAD_HALF_WIDTH, BARRIER_DISTANCE } from './physics/circuit.js';
import { getTrack } from './tracks.js';
import { createStaggeredCubeUpdater } from './staggered-reflections.js';

export function createVehicleShadow(scene) {
  const shadow = MeshBuilder.CreateDisc('vehicle contact shadow', { radius: 1, tessellation: 48 }, scene);
  shadow.rotation.x = Math.PI/2; shadow.scaling.set(2.8, 1.35, 1);
  const mat = new StandardMaterial('soft contact shadow', scene);
  mat.disableLighting = true; mat.emissiveColor = Color3.Black(); mat.diffuseColor = Color3.Black();
  mat.backFaceCulling = false;
  if (typeof document !== 'undefined') {
    const tex = new DynamicTexture('contact falloff', 128, scene, false);
    const ctx = tex.getContext(), gradient = ctx.createRadialGradient(64,64,15,64,64,64);
    gradient.addColorStop(0,'rgba(0,0,0,0.68)'); gradient.addColorStop(0.65,'rgba(0,0,0,0.50)');
    gradient.addColorStop(1,'rgba(0,0,0,0)');
    ctx.clearRect(0,0,128,128); ctx.fillStyle = gradient; ctx.fillRect(0,0,128,128);
    tex.hasAlpha = true; tex.update(); mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true;
  } else mat.alpha = 0.35;
  shadow.material = mat;
  return shadow;
}

// All scenery is generated locally. Repeated objects share geometry and materials.
export function createCircuitEnvironment(scene, trackId) {
  const track = getTrack(trackId), circuit = getCircuit(track.id);
  const point = (index, offset = 0) => circuitPoint(index, offset, track.id);
  const nearest = (x, z) => nearestCircuit(x, z, track.id);
  const originalMeshes = new Set(scene.meshes), originalMaterials = new Set(scene.materials), originalTextures = new Set(scene.textures);
  const originalEnvironment = scene.environmentTexture;
  const sun = scene.lights.find(light => light instanceof DirectionalLight);
  const shadowGenerator = sun && scene.activeCamera && CascadedShadowGenerator.IsSupported
    ? new CascadedShadowGenerator(1024, sun, false, scene.activeCamera, true) : null;
  if (shadowGenerator) {
    shadowGenerator.numCascades = 3;
    shadowGenerator.lambda = 0.72;
    shadowGenerator.shadowMaxZ = 420;
    shadowGenerator.stabilizeCascades = true;
    shadowGenerator.cascadeBlendPercentage = 0.12;
    shadowGenerator.filter = ShadowGenerator.FILTER_PCF;
    shadowGenerator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadowGenerator.bias = 0.00045;
    shadowGenerator.normalBias = 0.025;
    shadowGenerator.depthClamp = true;
    sun.shadowEnabled = true;
    scene.shadowsEnabled = true;
  }
  let seed = 1847;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function material(name, color, shine = 0.04) {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = new Color3(...color);
    m.specularColor = new Color3(shine, shine, shine);
    m.backFaceCulling = false;
    return m;
  }
  const asphalt = material('circuit asphalt', [0.24, 0.25, 0.26], 0.10);
  const grass = material('sunlit turf', [0.23, 0.30, 0.15]);
  const gravel = material('gravel runoff', [0.49, 0.43, 0.32]);
  const white = material('painted white', [0.87, 0.86, 0.79]);
  const kerb = material('painted kerbs', [1, 1, 1]);
  kerb.diffuseColor = Color3.White();
  const rail = material('galvanized rail', [0.40, 0.45, 0.46], 0.35);
  const dark = material('circuit structure', [0.12, 0.16, 0.18]);
  const foliage = material('leaf canopy', [0.19, 0.28, 0.12]);
  foliage.twoSidedLighting = true;
  foliage.emissiveColor = new Color3(0.028, 0.045, 0.014);
  const bark = material('tree trunks', [0.24, 0.19, 0.13]);
  const hill = material('distant hills', [0.28, 0.38, 0.26]);
  const concrete = material('grandstand concrete', [0.37, 0.40, 0.39]);
  const accent = material(`${track.name} circuit accent`, [0.06, 0.29, 0.42]);
  const ground = MeshBuilder.CreateGround('landscape', { width: 1800, height: 1800 }, scene);
  ground.position.y = -0.15; ground.material = grass; ground.freezeWorldMatrix();

  // RGBA tangent normal map: RGB is the fallback normal, alpha is shallow
  // height for Babylon's built-in angle-adaptive 4–15 step POM shader.
  const bumpSize = 128, bumpPixels = new Uint8Array(bumpSize*bumpSize*4);
  const crackLines = Array.from({ length: 9 }, (_, i) => ({
    x: (i*47+19)%bumpSize, y: (i*71+13)%bumpSize,
    dx: 12+(i*17)%35, dy: 8+(i*29)%37
  }));
  const heights = new Float32Array(bumpSize*bumpSize);
  for (let y = 0; y < bumpSize; y++) for (let x = 0; x < bumpSize; x++) {
    let height = 0.49 + Math.sin(x*0.23+y*0.11)*0.025 + Math.cos(y*0.19-x*0.07)*0.018;
    for (const line of crackLines) {
      const t = Math.max(0, Math.min(1, ((x-line.x)*line.dx+(y-line.y)*line.dy)/(line.dx*line.dx+line.dy*line.dy)));
      const distance = Math.hypot(x-line.x-t*line.dx, y-line.y-t*line.dy);
      if (distance < 1.5) height = Math.min(height, 0.16+distance*0.08);
    }
    heights[y*bumpSize+x] = height;
  }
  for (let y = 0; y < bumpSize; y++) for (let x = 0; x < bumpSize; x++) {
    const i = (y*bumpSize+x)*4, at = y*bumpSize+x;
    const left = heights[y*bumpSize+Math.max(0,x-1)], right = heights[y*bumpSize+Math.min(bumpSize-1,x+1)];
    const up = heights[Math.max(0,y-1)*bumpSize+x], down = heights[Math.min(bumpSize-1,y+1)*bumpSize+x];
    bumpPixels[i] = Math.max(0,Math.min(255,Math.round(128+(left-right)*230)));
    bumpPixels[i+1] = Math.max(0,Math.min(255,Math.round(128+(up-down)*230)));
    bumpPixels[i+2] = 255; bumpPixels[i+3] = Math.round(heights[at]*255);
  }
  const detailBump = RawTexture.CreateRGBATexture(bumpPixels, bumpSize, bumpSize, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  detailBump.name = `${track.id} shallow surface relief and height`;
  detailBump.wrapU = Texture.WRAP_ADDRESSMODE; detailBump.wrapV = Texture.WRAP_ADDRESSMODE;
  detailBump.anisotropicFilteringLevel = 4;
  const detailMaterials = [kerb, concrete];
  for (const detailMaterial of detailMaterials) {
    detailMaterial.bumpTexture = detailBump;
    detailMaterial.bumpTexture.level = 0.24;
    detailMaterial.useParallax = false;
    detailMaterial.useParallaxOcclusion = true;
    detailMaterial.parallaxScaleBias = detailMaterial === kerb ? 0.008 : 0.005;
  }

  // Seamless, world-space grain keeps the road legible at low camera angles.
  if (typeof document !== 'undefined') {
    const roadTexture = new Texture(new URL('./assets/asphalt.png', import.meta.url).href,
      scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    roadTexture.anisotropicFilteringLevel = 8;
    asphalt.diffuseTexture = roadTexture;
    function grain(name, target, base, range, scale) {
      const texture = new DynamicTexture(name, 256, scene, true);
      const ctx = texture.getContext(), pixels = ctx.createImageData(256, 256);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const shade = base + random()*range;
        pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = shade;
        pixels.data[i+3] = 255;
      }
      ctx.putImageData(pixels, 0, 0); texture.update();
      texture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);
      texture.anisotropicFilteringLevel = 8;
      texture.uScale = texture.vScale = scale;
      target.diffuseTexture = texture;
    }
    grain('turf grain', grass, 205, 50, 100);
    grain('gravel grain', gravel, 185, 70, 1);
    // Locally generated sky reflections give painted bodywork a daylight sheen.
    const faces = Array.from({ length: 6 }, (_, face) => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createLinearGradient(0, 0, 0, 128);
      gradient.addColorStop(0, face === 3 ? '#60634d' : '#6995b6');
      gradient.addColorStop(0.48, face === 3 ? '#60634d' : '#d1d9d2');
      gradient.addColorStop(0.56, '#738369'); gradient.addColorStop(1, '#424936');
      ctx.fillStyle = gradient; ctx.fillRect(0,0,128,128);
      if (face !== 3) {
        const sun = ctx.createRadialGradient(32,32,0,32,32,27);
        sun.addColorStop(0,'#fff9de'); sun.addColorStop(0.2,'#f8ead0aa'); sun.addColorStop(1,'#f8ead000');
        ctx.fillStyle = sun; ctx.fillRect(0,0,128,128);
      }
      return canvas.toDataURL('image/png');
    });
    scene.environmentTexture = CubeTexture.CreateFromImages(faces, scene, false);
    scene.environmentIntensity = 0.75;
  }
  function ribbon(name, a, b, yA, yB, mat, colors) {
    const positions = [], indices = [], normals = [], uvs = [], vertexColors = [];
    for (let i = 0; i < circuit.length; i++) {
      const j = (i+1)%circuit.length;
      const p = [point(i,a), point(i,b), point(j,a), point(j,b)];
      const index = positions.length/3;
      for (let k = 0; k < 4; k++) {
        positions.push(p[k].x, k%2 ? yB : yA, p[k].z);
        normals.push(0, 1, 0);
        uvs.push(p[k].x/5, p[k].z/5);
        if (colors) vertexColors.push(...colors(i), 1);
      }
      indices.push(index, index+1, index+2, index+1, index+3, index+2);
    }
    const mesh = new Mesh(name, scene), data = new VertexData();
    data.positions = positions; data.indices = indices; data.normals = normals; data.uvs = uvs;
    if (colors) data.colors = vertexColors;
    data.applyToMesh(mesh); mesh.material = mat; mesh.freezeWorldMatrix();
    return mesh;
  }
  const w = ROAD_HALF_WIDTH;
  ribbon('road surface', -w, w, 0.02, 0.02, asphalt);
  for (const side of [-1, 1]) {
    ribbon('gravel trap', side*(w+1.25), side*(w+4.5), -0.05, -0.05, gravel);
    ribbon('white edge line', side*(w-0.24), side*w, 0.035, 0.035, white);
    ribbon('red white kerbs', side*w, side*(w+1.25), 0.04, 0.075, kerb,
      i => Math.floor(i/2)%2 ? [0.82,0.82,0.76] : [0.70,0.10,0.075]);
    const r = side*BARRIER_DISTANCE;
    for (const h of [0.34, 0.68, 1.02]) ribbon('armco rail', r, r, h, h+0.16, rail);
  }
  const crackMaterial = material('braking-zone crack relief', [0.24,0.25,0.26], 0.08);
  crackMaterial.bumpTexture = detailBump; crackMaterial.bumpTexture.level = 0.18;
  crackMaterial.useParallax = false; crackMaterial.useParallaxOcclusion = true;
  crackMaterial.parallaxScaleBias = 0.003;
  if (asphalt.diffuseTexture) crackMaterial.diffuseTexture = asphalt.diffuseTexture;
  const crackMeshes = [];
  const cornerCandidates = [];
  const wrapPointIndex = index => ((index % circuit.length) + circuit.length) % circuit.length;
  for (let i = 0; i < circuit.length; i++) {
    const prev = point(wrapPointIndex(i-1)), here = point(i), next = point(wrapPointIndex(i+1));
    const a = Math.atan2(here.z-prev.z, here.x-prev.x), b = Math.atan2(next.z-here.z, next.x-here.x);
    const turn = Math.abs(Math.atan2(Math.sin(b-a), Math.cos(b-a)));
    if (turn > 0.025) cornerCandidates.push({ i, turn });
  }
  const corners = cornerCandidates.filter((entry, index, all) => entry.turn >= (all[index-1]?.turn || 0) && entry.turn >= (all[index+1]?.turn || 0))
    .filter((entry, index, all) => index === 0 || entry.i-all[index-1].i > 18).slice(0, 8);
  for (const { i } of corners) {
    // Narrow patches sit near the outer road edge, away from the normal tyre line.
    const side = nearest(point(i).x, point(i).z).nx > 0 ? 1 : -1;
    const positions = [], indices = [], normals = [], uvs = [];
    for (let step = -1; step <= 1; step++) {
      const center = point(wrapPointIndex(i+step), side*7.12), edge = point(wrapPointIndex(i+step), side*7.76);
      positions.push(center.x,0.028,center.z, edge.x,0.028,edge.z);
      normals.push(0,1,0, 0,1,0);
      uvs.push(center.x/2,center.z/2, edge.x/2,edge.z/2);
      if (step < 1) {
        const n = (step+1)*2;
        indices.push(n,n+1,n+2,n+1,n+3,n+2);
      }
    }
    const patch = new Mesh('braking-zone cracks', scene), data = new VertexData();
    data.positions=positions; data.indices=indices; data.normals=normals; data.uvs=uvs;
    data.applyToMesh(patch); patch.material=crackMaterial; patch.freezeWorldMatrix(); crackMeshes.push(patch);
  }
  function box(name, x, y, z, width, height, depth, mat) {
    const m = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    m.position.set(x,y,z); m.material = mat; m.freezeWorldMatrix(); return m;
  }
  function instance(source, name, x, y, z, sx, sy, sz, rotation = 0) {
    const m = source.createInstance(name);
    m.position.set(x,y,z); m.scaling.set(sx,sy,sz); m.rotation.y = rotation;
    m.freezeWorldMatrix();
  }
  const post = MeshBuilder.CreateBox('rail post source', { width: 0.16, height: 1.3, depth: 0.16 }, scene);
  post.material = rail; post.isVisible = false;
  const fenceLines = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < circuit.length; i += 2) {
      const p = point(i, side*BARRIER_DISTANCE);
      instance(post, 'rail upright', p.x, 0.48, p.z, 1, 1, 1);
    }
    for (let i = 0; i < circuit.length; i += 2) {
      const a = point(i, side*(BARRIER_DISTANCE+0.1));
      const b = point((i+2)%circuit.length, side*(BARRIER_DISTANCE+0.1));
      fenceLines.push([new Vector3(a.x,1.1,a.z), new Vector3(a.x,3.2,a.z)]);
      for (const h of [1.65,2.4,3.2])
        fenceLines.push([new Vector3(a.x,h,a.z), new Vector3(b.x,h,b.z)]);
    }
  }
  const fence = MeshBuilder.CreateLineSystem('catch fencing', { lines: fenceLines }, scene);
  fence.color = new Color3(0.28,0.31,0.29); fence.alpha = 0.65;
  const treePlanes = [];
  if (typeof document !== 'undefined') {
    for (let variant = 0; variant < 3; variant++) {
      const tex = new DynamicTexture('woodland '+variant, 512, scene, true);
      const ctx = tex.getContext(); ctx.clearRect(0,0,512,512);
      const tips = [];
      function branch(x,y,angle,length,width,depth) {
        const ex = x+Math.cos(angle)*length, ey = y+Math.sin(angle)*length;
        ctx.strokeStyle = depth > 2 ? '#504330' : '#66543a';
        ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath();
        ctx.moveTo(x,y); ctx.lineTo(ex,ey); ctx.stroke();
        if (!depth) { tips.push([ex,ey]); return; }
        branch(ex,ey,angle-0.27-random()*0.42,length*(0.63+random()*0.12),width*0.65,depth-1);
        branch(ex,ey,angle+0.25+random()*0.44,length*(0.64+random()*0.12),width*0.65,depth-1);
        if (depth > 2) branch(ex,ey,angle+(random()-0.5)*0.30,length*0.70,width*0.57,depth-1);
      }
      branch(256,505,-Math.PI/2+(variant-1)*0.025,140,19,4);
      const shades = [
        ['#263b22','#34482a','#405732','#50633b','#607348'],
        ['#253b27','#334a2a','#3d5833','#4d6540','#60774a'],
        ['#343d24','#46502e','#535e36','#647042','#78814e']
      ][variant];
      // Layer small leaf clusters around each branch tip.
      for (const [x,y] of tips) {
        for (let i=0; i<220; i++) {
          const a = random()*Math.PI*2, r = Math.sqrt(random())*(31+variant*4);
          ctx.fillStyle = shades[Math.floor(random()*shades.length)];
          ctx.beginPath(); ctx.ellipse(x+Math.cos(a)*r,y+Math.sin(a)*r*0.78,
            2+random()*5,1.5+random()*3,random()*Math.PI,0,Math.PI*2); ctx.fill();
        }
      }
      tex.hasAlpha = true; tex.update();
      tex.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);
      tex.lodGenerationOffset = 0.65;
      tex.anisotropicFilteringLevel = 4;
      const leaf = material('woodland cutout '+variant, [1,1,1], 0);
      leaf.diffuseTexture = tex; leaf.useAlphaFromDiffuseTexture = true;
      leaf.transparencyMode = 1; leaf.alphaCutOff = 0.32;
      leaf.backFaceCulling = false;
      leaf.twoSidedLighting = true;
      leaf.emissiveColor = new Color3(0.035, 0.055, 0.018);
      const plane = MeshBuilder.CreatePlane('tree card source '+variant, { size: 1 }, scene);
      plane.material = leaf; plane.isVisible = false; treePlanes.push(plane);
    }
  }
  const trunk = MeshBuilder.CreateCylinder('trunk source', { height: 1, diameter: 1, tessellation: 5 }, scene);
  trunk.material = bark; trunk.isVisible = false;
  const crown = MeshBuilder.CreateSphere('canopy source', { diameter: 2, segments: 5 }, scene);
  crown.material = foliage; crown.isVisible = false;
  for (let i = 0; i < 520; i++) {
    const x = (random()-0.5)*510, z = (random()-0.5)*360-35;
    if (nearest(x,z).distance < 30 || (track.id === 'lantern-park' && Math.abs(x)<72 && z< -19 && z> -55)) continue;
    const h = 4+random()*5, r = 1.5+random()*2.4;
    if (treePlanes.length) {
      const source = treePlanes[Math.floor(random()*treePlanes.length)], angle = random()*Math.PI;
      instance(source, 'woodland', x, h/2-0.15, z, h*0.84, h, 1, angle);
      instance(source, 'woodland cross', x, h/2-0.15, z, h*0.84, h, 1, angle+Math.PI/2);
      continue;
    }
    instance(trunk, 'tree', x, h*0.35-0.15, z, 0.34, h*0.7, 0.34);
    instance(crown, 'tree crown', x, h*0.80, z, r, h*0.45, r*0.88, random()*6.28);
    instance(crown, 'tree branch canopy', x+r*0.57, h*0.69, z+r*0.30,
      r*0.67, h*0.26, r*0.68, random()*6.28);
    instance(crown, 'tree branch canopy', x-r*0.54, h*0.72, z-r*0.21,
      r*0.66, h*0.29, r*0.65, random()*6.28);
  }
  const mountain = MeshBuilder.CreateSphere('hill source', { diameter: 2, segments: 9 }, scene);
  mountain.material = hill; mountain.isVisible = false;
  for (let i = 0; i < 26; i++) {
    const a = i/26*Math.PI*2, radius = 410+random()*65;
    instance(mountain, 'foothills', Math.cos(a)*radius, -5, Math.sin(a)*radius-45,
      48+random()*65, 12+random()*23, 45+random()*48, random()*6.28);
  }
  // Pit wall and stepped grandstand inside the circuit.
  box('pit building', -12, 2.1, -40, 82, 4.2, 9, concrete);
  box('pit roof', -12, 4.4, -40, 85, 0.38, 10.5, dark);
  box('pit fascia', -12, 3.65, -35.3, 82, 0.55, 0.16, accent);
  for (let x = -50; x <= 26; x += 5)
    box('pit garage door', x, 1.4, -35.42, 3.9, 2.45, 0.14, dark);
  for (let row = 0; row < 5; row++)
    box('grandstand seating', 54, 0.45+row*0.48, -35-row*1.15, 24, 0.5, 1.2, row%2 ? accent : concrete);
  // Start line and grid boxes follow the straight.
  const square = MeshBuilder.CreateBox('start line source', { width: 0.65, height: 0.012, depth: 0.65 }, scene);
  square.material = white; square.isVisible = false;
  for (let row = 0; row < 2; row++) for (let col = 0; col < 24; col++)
    if ((row+col)%2 === 0) instance(square, 'start checker', -62+row*0.65, 0.045, -7.5+col*0.65, 1,1,1);
  for (let x = -112; x < -68; x += 12) for (const z of [-3.8, 3.8]) {
    box('grid marking', x, 0.043, z, 0.12, 0.012, 2.5, white);
  }
  // Start gantry, with a locally rendered sign facing the grid.
  for (const z of [-18,18]) {
    box('gantry support', -53, 3.7, z, 0.5, 7.4, 0.5, dark);
    box('gantry footing', -53, 0.2, z, 1.4, 0.5, 1.4, concrete);
  }
  box('gantry crossbeam', -53, 7.3, 0, 0.55, 0.55, 37, dark);
  box('gantry sign backing', -53.2, 6.7, 0, 0.35, 2.1, 19, accent);
  if (typeof document !== 'undefined') {
    const signTexture = new DynamicTexture('Lantern Park signage', { width: 1024, height: 128 }, scene, true);
    const ctx = signTexture.getContext();
    ctx.fillStyle = '#16232b'; ctx.fillRect(0,0,1024,128);
    ctx.fillStyle = '#edbc4f'; ctx.fillRect(0,0,14,128); ctx.fillRect(0,119,1024,9);
    ctx.font = 'italic 900 58px Arial'; ctx.textAlign = 'center'; ctx.fillStyle = '#f3f4ef';
    ctx.fillText('LANTERN PARK', 512, 78);
    signTexture.update();
    const signMaterial = material('gantry sign', [1,1,1], 0);
    signMaterial.diffuseTexture = signTexture; signMaterial.emissiveColor = new Color3(0.25,0.25,0.25);
    const sign = MeshBuilder.CreatePlane('Lantern Park sign', { width: 18.6, height: 1.9 }, scene);
    sign.position.set(-53.41, 6.7, 0); sign.rotation.y = Math.PI/2; sign.material = signMaterial;
  }
  const environmentMeshes = scene.meshes.filter(mesh => !originalMeshes.has(mesh));
  const environmentMaterials = scene.materials.filter(mat => !originalMaterials.has(mat));
  let reflectionProbe = null, reflectionObserver = null;
  if (typeof document !== 'undefined' && scene.environmentTexture) {
    reflectionProbe = new ReflectionProbe(`${track.id} staggered road reflection`, 96, scene, true, false, true);
    reflectionProbe.position.set(0, 2.5, 0);
    reflectionProbe.refreshRate = 0;
    reflectionProbe.renderList = environmentMeshes.filter(mesh => mesh !== scene.getMeshByName('road surface') && mesh.isVisible);
    reflectionProbe.cubeTexture.coordinatesMode = Texture.CUBIC_MODE;
    reflectionProbe.cubeTexture.level = 0.24;
    asphalt.reflectionTexture = reflectionProbe.cubeTexture;
    asphalt.reflectionTexture.level = 0.11;
    const updateReflections = createStaggeredCubeUpdater(scene, reflectionProbe, 1);
    if (updateReflections) reflectionObserver = scene.onBeforeRenderObservable.add(updateReflections);
    else reflectionProbe.refreshRate = 8;
  }
  const environmentTextures = scene.textures.filter(texture => !originalTextures.has(texture) && texture !== reflectionProbe?.cubeTexture);
  const shadowCasters = environmentMeshes.filter(mesh => mesh.isVisible && !['landscape', 'road surface', 'gravel trap', 'white edge line', 'red white kerbs'].includes(mesh.name));
  for (const mesh of environmentMeshes) if (mesh.isVisible && !mesh.sourceMesh) mesh.receiveShadows = true;
  const shadowMap = shadowGenerator?.getShadowMap();
  const updateShadowCasters = () => {
    const camera = scene.activeCamera;
    if (!shadowMap || !camera) return;
    const frustum = camera.getFrustumPlanes();
    shadowMap.renderList = shadowCasters.filter(mesh => mesh.isEnabled() && mesh.isVisible && mesh.isInFrustum(frustum));
  };
  const shadowObserver = shadowMap ? scene.onBeforeRenderObservable.add(updateShadowCasters) : null;
  let parallaxQuality = false;
  const updateParallax = () => {
    const camera = scene.activeCamera;
    if (!camera) return;
    const carToTrack = nearest(camera.position.x, camera.position.z).distance;
    const pitDistance = Math.hypot(camera.position.x+12, camera.position.z+40);
    const cracksNear = crackMeshes.some(mesh => Vector3.Distance(camera.position, mesh.getBoundingInfo().boundingSphere.centerWorld) < 28);
    kerb.useParallax = parallaxQuality && carToTrack < 25;
    kerb.useParallaxOcclusion = kerb.useParallax;
    concrete.useParallax = parallaxQuality && pitDistance < 38;
    concrete.useParallaxOcclusion = concrete.useParallax;
    crackMaterial.useParallax = parallaxQuality && cracksNear;
    crackMaterial.useParallaxOcclusion = crackMaterial.useParallax;
  };
  const parallaxObserver = scene.onBeforeRenderObservable.add(updateParallax);
  return {
    asphalt,
    detailBump,
    crackMeshes,
    reflectionProbe,
    shadowGenerator,
    addShadowCaster(mesh) {
      if (!shadowGenerator || !mesh || shadowCasters.includes(mesh)) return;
      if (!mesh.sourceMesh) mesh.receiveShadows = true;
      shadowCasters.push(mesh);
      shadowGenerator.addShadowCaster(mesh, true);
      if (reflectionProbe && !reflectionProbe.renderList.includes(mesh)) reflectionProbe.renderList.push(mesh);
    },
    setShadowFilter(mode = 'pcf') {
      if (!shadowGenerator) return;
      shadowGenerator.filter = mode === 'pcss' ? ShadowGenerator.FILTER_PCSS : ShadowGenerator.FILTER_PCF;
      shadowGenerator.filteringQuality = mode === 'pcss' ? ShadowGenerator.QUALITY_MEDIUM : ShadowGenerator.QUALITY_HIGH;
      if (mode === 'pcss') shadowGenerator.contactHardeningLightSizeUVRatio = 0.04;
    },
    setParallaxQuality(mode = 'normal') { parallaxQuality = mode === 'high'; },
    dispose() {
      if (shadowObserver) scene.onBeforeRenderObservable.remove(shadowObserver);
      if (reflectionObserver) scene.onBeforeRenderObservable.remove(reflectionObserver);
      if (parallaxObserver) scene.onBeforeRenderObservable.remove(parallaxObserver);
      shadowGenerator?.dispose();
      reflectionProbe?.dispose();
      for (const mesh of environmentMeshes) mesh.dispose(false, false);
      for (const mat of environmentMaterials) mat.dispose(false, false);
      for (const texture of environmentTextures) texture.dispose();
      scene.environmentTexture = originalEnvironment || null;
    }
  };
}
