import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { circuitPoint, nearestCircuit } from './physics/circuit.js';
import { DEFAULT_TRACK, getTrack, trackCircuit } from './tracks.js';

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
export function createCircuitEnvironment(scene, trackId = DEFAULT_TRACK) {
  const track = getTrack(trackId), circuit = trackCircuit(track.id);
  const roadHalfWidth = track.roadHalfWidth, barrierDistance = track.barrierDistance;
  const meshSnapshot = new Set(scene.meshes), materialSnapshot = new Set(scene.materials), textureSnapshot = new Set(scene.textures);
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
  const grass = material('sunlit terrain', track.palette.turf);
  const gravel = material('circuit runoff', track.palette.runoff);
  const white = material('painted white', [0.87, 0.86, 0.79]);
  const kerb = material('painted kerbs', [1, 1, 1]);
  kerb.diffuseColor = Color3.White();
  const rail = material('galvanized rail', [0.40, 0.45, 0.46], 0.35);
  const dark = material('circuit structure', [0.12, 0.16, 0.18]);
  const foliage = material('leaf canopy', [0.19, 0.28, 0.12]);
  const bark = material('tree trunks', [0.24, 0.19, 0.13]);
  const hill = material('distant hills', [0.28, 0.38, 0.26]);
  const concrete = material('grandstand concrete', [0.37, 0.40, 0.39]);
  const accent = material(track.name+' circuit accent', track.palette.accent);
  const ground = MeshBuilder.CreateGround('landscape', { width: 1800, height: 1800 }, scene);
  ground.position.y = -0.15; ground.material = grass; ground.freezeWorldMatrix();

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
      gradient.addColorStop(0, track.palette.sky[0]);
      gradient.addColorStop(0.48, track.palette.sky[1]);
      gradient.addColorStop(0.56, track.palette.sky[2]); gradient.addColorStop(1, '#424936');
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
      const p = [circuitPoint(i,a,track.id), circuitPoint(i,b,track.id), circuitPoint(j,a,track.id), circuitPoint(j,b,track.id)];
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
  const w = roadHalfWidth;
  ribbon('road surface', -w, w, 0.02, 0.02, asphalt);
  for (const side of [-1, 1]) {
    ribbon('gravel trap', side*(w+1.25), side*(w+4.5), -0.05, -0.05, gravel);
    ribbon('white edge line', side*(w-0.24), side*w, 0.035, 0.035, white);
    ribbon('red white kerbs', side*w, side*(w+1.25), 0.04, 0.075, kerb,
      i => Math.floor(i/2)%2 ? [0.82,0.82,0.76] : [0.70,0.10,0.075]);
    const r = side*barrierDistance;
    for (const h of [0.34, 0.68, 1.02]) ribbon('armco rail', r, r, h, h+0.16, rail);
  }
  function box(name, x, y, z, width, height, depth, mat, rotation = 0) {
    const m = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    m.position.set(x,y,z); m.rotation.y = rotation; m.material = mat; m.freezeWorldMatrix(); return m;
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
      const p = circuitPoint(i, side*barrierDistance, track.id);
      instance(post, 'rail upright', p.x, 0.48, p.z, 1, 1, 1);
    }
    for (let i = 0; i < circuit.length; i += 2) {
      const a = circuitPoint(i, side*(barrierDistance+0.1), track.id);
      const b = circuitPoint((i+2)%circuit.length, side*(barrierDistance+0.1), track.id);
      fenceLines.push([new Vector3(a.x,1.1,a.z), new Vector3(a.x,3.2,a.z)]);
      for (const h of [1.65,2.4,3.2])
        fenceLines.push([new Vector3(a.x,h,a.z), new Vector3(b.x,h,b.z)]);
    }
  }
  const fence = MeshBuilder.CreateLineSystem('catch fencing', { lines: fenceLines }, scene);
  fence.color = new Color3(0.28,0.31,0.29); fence.alpha = 0.65;
  const treePlanes = [];
  if (['forest','ridge'].includes(track.environment) && typeof document !== 'undefined') {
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
      const leaf = material('woodland cutout '+variant, [1,1,1], 0);
      leaf.diffuseTexture = tex; leaf.useAlphaFromDiffuseTexture = true;
      leaf.transparencyMode = 1; leaf.alphaCutOff = 0.36;
      const plane = MeshBuilder.CreatePlane('tree card source '+variant, { size: 1 }, scene);
      plane.material = leaf; plane.isVisible = false; treePlanes.push(plane);
    }
  }
  const trunk = MeshBuilder.CreateCylinder('trunk source', { height: 1, diameter: 1, tessellation: 5 }, scene);
  trunk.material = bark; trunk.isVisible = false;
  const crown = MeshBuilder.CreateSphere('canopy source', { diameter: 2, segments: 5 }, scene);
  crown.material = foliage; crown.isVisible = false;
  const treeCount = track.environment === 'forest' ? 520 : track.environment === 'ridge' ? 340 : 0;
  for (let i = 0; i < treeCount; i++) {
    const x = (random()-0.5)*510, z = (random()-0.5)*360-35;
    if (nearestCircuit(x,z,track.id).distance < 30 || (Math.abs(x)<72 && z< -19 && z> -55)) continue;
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
  // Place a nearer line of trees along each circuit so every venue has a
  // readable landscape at corner speed, while keeping trunks outside runoff.
  const roadsideTrees = track.environment === 'forest' ? 24
    : track.environment === 'ridge' ? 28 : track.environment === 'harbour' ? 14 : 12;
  for (let i = 0; i < roadsideTrees; i++) {
    const index = Math.floor(i*circuit.length/roadsideTrees);
    for (const side of [-1,1]) {
      const p = circuitPoint(index, side*(barrierDistance+24+random()*8), track.id);
      const h = track.environment === 'speedway' ? 4.5+random()*2.4 : 5.5+random()*4.5;
      const r = 1.8+random()*1.5;
      instance(trunk, 'trackside tree trunk', p.x, h*0.32-0.08, p.z, 0.36, h*0.64, 0.36, random()*6.28);
      instance(crown, 'trackside tree canopy', p.x, h*0.76, p.z, r, h*0.44, r*0.9, random()*6.28);
      instance(crown, 'trackside tree foliage', p.x+r*0.38, h*0.67, p.z-r*0.24,
        r*0.7,h*0.26,r*0.68,random()*6.28);
    }
  }
  const mountain = MeshBuilder.CreateSphere('hill source', { diameter: 2, segments: 9 }, scene);
  mountain.material = hill; mountain.isVisible = false;
  if (track.environment === 'forest' || track.environment === 'ridge') {
    for (let i = 0; i < 26; i++) {
      const a = i/26*Math.PI*2, radius = 410+random()*65;
      instance(mountain, 'foothills', Math.cos(a)*radius, -5, Math.sin(a)*radius-45,
        48+random()*65, 12+random()*23, 45+random()*48, random()*6.28);
    }
  }
  if (track.environment === 'harbour') {
    const water = material('Lantern Bay water', [0.08,0.25,0.32], 0.74);
    water.specularPower = 96;
    const sea = MeshBuilder.CreateGround('harbour water', { width: 900, height: 260 }, scene);
    sea.position.set(0,-0.11,-285); sea.material = water; sea.freezeWorldMatrix();
    const crane = material('dock crane safety paint', [0.81,0.39,0.11]);
    const craneDark = material('dock crane steel', [0.16,0.21,0.24], 0.45);
    for (const x of [-112,-24,74,145]) {
      box('freight warehouse', x, 6, 58, 55, 12, 30, dark);
      box('warehouse roof', x, 12.2, 58, 58, 0.7, 33, concrete);
      for (let bay = -2; bay <= 2; bay++)
        box('warehouse door', x+bay*9, 3.4, 42.7, 7.5, 5.8, 0.2, craneDark);
      box('container stack', x-13, 2, 82, 22, 4, 10, accent);
      box('container stack', x+11, 2, 84, 22, 4, 10, crane);
      box('container stack', x-13, 6, 82, 22, 4, 10, dark);
      box('container ribs', x-13, 4, 76.8, 22, 0.2, 0.2, concrete);
      box('container ribs', x+11, 4, 78.8, 22, 0.2, 0.2, concrete);
    }
    for (const x of [-145,-48,54,142]) {
      box('port crane tower', x, 14, 91, 1.4, 28, 1.4, craneDark);
      box('port crane boom', x+13, 28, 91, 27, 1.2, 1.2, crane);
      box('port crane counterweight', x-7, 28, 91, 8, 2.4, 3, craneDark);
      box('port crane cable', x+22, 20, 91, 0.28, 15, 0.28, dark);
    }
  }
  if (track.environment === 'speedway') {
    const floodlight = material('floodlight housing', [0.85,0.84,0.73], 0.3);
    for (const side of [-1,1]) for (let x = -122; x <= 138; x += 52) {
      const z = side*34;
      const pole = MeshBuilder.CreateCylinder('speedway light mast', { height: 18, diameter: 0.48, tessellation: 8 }, scene);
      pole.position.set(x,9,z); pole.material = rail; pole.freezeWorldMatrix();
      box('speedway light bank', x, 18.1, z, 5.6, 0.42, 1.15, floodlight);
    }
  }
  // Pit wall and stepped grandstand inside the circuit.
  const pit = track.pit;
  box('pit building', pit.x, 2.1, pit.z, 82, 4.2, 9, concrete);
  box('pit roof', pit.x, 4.4, pit.z, 85, 0.38, 10.5, dark);
  box('pit fascia', pit.x, 3.65, pit.z+4.7, 82, 0.55, 0.16, accent);
  for (let x = pit.x-38; x <= pit.x+38; x += 5)
    box('pit garage door', x, 1.4, pit.z+4.58, 3.9, 2.45, 0.14, dark);
  // Compact curved grandstands and visible supporters follow every circuit.
  const fanColors = [[0.82,0.22,0.12],[0.10,0.37,0.62],[0.92,0.72,0.20],[0.82,0.84,0.86],[0.20,0.47,0.30]]
    .map((color, i) => material('supporter shirt '+i, color));
  const fanBodies = fanColors.map((mat, i) => {
    const body = MeshBuilder.CreateBox('supporter body source '+i, { width: 0.42, height: 0.68, depth: 0.28 }, scene);
    body.material = mat; body.isVisible = false; return body;
  });
  const skinColors = [[0.72,0.53,0.39],[0.52,0.34,0.24],[0.86,0.68,0.52],[0.34,0.22,0.17]];
  const fanHeads = skinColors.map((color, i) => {
    const head = MeshBuilder.CreateSphere('supporter head source '+i, { diameter: 0.34, segments: 6 }, scene);
    head.material = material('supporter skin '+i, color); head.isVisible = false; return head;
  });
  const standSegments = Math.ceil(circuit.length/14);
  for (let segment = 0; segment < standSegments; segment++) {
    const index = Math.floor(segment*circuit.length/standSegments);
    const p = circuitPoint(index, 0, track.id), q = circuitPoint((index+1)%circuit.length, 0, track.id);
    const heading = Math.atan2(q.z-p.z,q.x-p.x);
    for (const side of [-1,1]) for (let row = 0; row < 3; row++) {
      const stand = circuitPoint(index, side*(barrierDistance+7.5+row*1.45), track.id);
      box('curved grandstand seating', stand.x, 0.22+row*0.68, stand.z,
        22,0.5,1.5,row%2 ? accent : concrete,-heading);
      for (let col = -3; col <= 3; col++) {
        const seat = circuitPoint((index+col+circuit.length)%circuit.length,
          side*(barrierDistance+7.5+row*1.45), track.id);
        const y = 0.96+row*0.68, variant = Math.floor(random()*fanBodies.length);
        const body = fanBodies[variant].createInstance('track supporter');
        body.position.set(seat.x,y,seat.z); body.scaling.set(0.9+random()*0.2,0.9+random()*0.15,1);
        body.freezeWorldMatrix();
        const head = fanHeads[Math.floor(random()*fanHeads.length)].createInstance('track supporter head');
        head.position.set(seat.x,y+0.56,seat.z); head.freezeWorldMatrix();
      }
    }
  }
  // A visible sun disc and soft halo sit beyond the circuit horizon.
  const sunMat = material('warm sun disc', [1,0.82,0.48], 0);
  sunMat.disableLighting = true; sunMat.emissiveColor = new Color3(1,0.72,0.36);
  const sunDisc = MeshBuilder.CreateSphere('low evening sun', { diameter: 18, segments: 12 }, scene);
  sunDisc.position.set(-30,82,-235); sunDisc.material = sunMat; sunDisc.freezeWorldMatrix();
  const haloMat = material('sun halo', [1,0.65,0.32], 0); haloMat.disableLighting = true;
  haloMat.emissiveColor = new Color3(0.34,0.18,0.08); haloMat.alpha = 0.17;
  const sunHalo = MeshBuilder.CreateSphere('sun glow', { diameter: 34, segments: 12 }, scene);
  sunHalo.position.copyFrom(sunDisc.position); sunHalo.material = haloMat; sunHalo.freezeWorldMatrix();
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
    const signTexture = new DynamicTexture(track.name+' start signage', { width: 1024, height: 128 }, scene, true);
    const ctx = signTexture.getContext();
    ctx.fillStyle = '#16232b'; ctx.fillRect(0,0,1024,128);
    ctx.fillStyle = '#edbc4f'; ctx.fillRect(0,0,14,128); ctx.fillRect(0,119,1024,9);
    ctx.font = 'italic 900 58px Arial'; ctx.textAlign = 'center'; ctx.fillStyle = '#f3f4ef';
    ctx.fillText(track.name.toUpperCase(), 512, 78);
    signTexture.update();
    const signMaterial = material('gantry sign', [1,1,1], 0);
    signMaterial.diffuseTexture = signTexture; signMaterial.emissiveColor = new Color3(0.25,0.25,0.25);
    const sign = MeshBuilder.CreatePlane(track.name+' start gantry sign', { width: 18.6, height: 1.9 }, scene);
    sign.position.set(-53.41, 6.7, 0); sign.rotation.y = Math.PI/2; sign.material = signMaterial;
  }
  const environmentTexture = scene.environmentTexture;
  const createdMeshes = scene.meshes.filter(mesh => !meshSnapshot.has(mesh));
  const createdMaterials = scene.materials.filter(mat => !materialSnapshot.has(mat));
  const createdTextures = scene.textures.filter(texture => !textureSnapshot.has(texture));
  let disposed = false;
  return {
    asphalt,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (scene.environmentTexture === environmentTexture) scene.environmentTexture = null;
      for (const mesh of createdMeshes) mesh.dispose(false, false);
      for (const mat of createdMaterials) mat.dispose(false, false);
      for (const texture of createdTextures) texture.dispose();
    }
  };
}
