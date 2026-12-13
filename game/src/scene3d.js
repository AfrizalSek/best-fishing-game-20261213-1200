// BAGAN MALAM 3D — Three.js scene.
// First-person over open water: no hut, no buildings in view.
// Hands + rod in the foreground swing on cast; the right hand
// cranks the reel handle while reeling. Everything animated is a
// pure function of (game state, t) so staged screenshots repeat
// byte-identically under the same renderer.

import * as THREE from '../vendor/three.module.min.js';
import { hash01 } from './rng.js';
import { buildFishSprite } from './fish2d.js';

export const VIEW_W = 1280;
export const VIEW_H = 480;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

function waveHeight(x, z, t) {
  return (
    Math.sin(x * 0.32 + t * 1.25) * 0.07 +
    Math.sin(z * 0.46 - t * 1.65) * 0.06 +
    Math.sin((x + z) * 0.21 + t * 0.85) * 0.09
  );
}

// Analytic wave normal (gradient of waveHeight) — avoids a full
// computeVertexNormals pass over the water grid every frame.
function waveNormal(x, z, t, out, i) {
  const dhdx = Math.cos(x * 0.32 + t * 1.25) * 0.0224 + Math.cos((x + z) * 0.21 + t * 0.85) * 0.0189;
  const dhdz = Math.cos(z * 0.46 - t * 1.65) * 0.0276 + Math.cos((x + z) * 0.21 + t * 0.85) * 0.0189;
  const inv = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
  out[i] = -dhdx * inv;
  out[i + 1] = inv;
  out[i + 2] = -dhdz * inv;
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makePlankTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6d4c2f';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 5; i++) {
    const y = i * 26;
    ctx.fillStyle = i % 2 ? '#755434' : '#654628';
    ctx.fillRect(0, y, 256, 24);
    ctx.strokeStyle = 'rgba(40,24,10,0.55)';
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      ctx.moveTo(x, y + 6 + hash01(i * 31 + x) * 12);
      ctx.lineTo(x + 14, y + 6 + hash01(i * 47 + x) * 12);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,18,8,0.8)';
  for (let i = 0; i < 5; i++) ctx.fillRect(0, i * 26 + 24, 256, 2);
  // nail heads + a wet sheen band along the water-side edge
  ctx.fillStyle = 'rgba(20,14,8,0.85)';
  for (let i = 0; i < 5; i++) {
    for (let x = 14; x < 256; x += 62) {
      ctx.beginPath();
      ctx.arc(x, i * 26 + 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const sheen = ctx.createLinearGradient(0, 96, 0, 128);
  sheen.addColorStop(0, 'rgba(180,220,255,0)');
  sheen.addColorStop(1, 'rgba(180,220,255,0.20)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 96, 256, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// --- fish: illustrated 2D sprites in 3D space (fish2d.js) ------------------
// buildFishSprite paints each species on canvas and bends the
// sprite plane with a travelling wave; this scene only places
// the sprites (heading, jump arcs, submersion tint, shadows).

// --- hands + rod rig ---------------------------------------------------------
function buildHand(skinMat, sleeveMat) {
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
  palm.scale.set(1.15, 0.72, 1.0);
  hand.add(palm);
  // four fingers curled around the grip (short angled cylinders)
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.085, 6), skinMat);
    finger.position.set(-0.045 + i * 0.03, -0.045, 0.045);
    finger.rotation.x = 1.15;
    finger.rotation.z = 0.25;
    hand.add(finger);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), skinMat);
    tip.position.set(-0.055 + i * 0.03, -0.075, 0.075);
    hand.add(tip);
    // knuckle bump + pale fingernail so the grip reads as fingers
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 5), skinMat);
    knuckle.position.set(-0.05 + i * 0.03, -0.055, 0.062);
    hand.add(knuckle);
    const nail = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4),
      new THREE.MeshLambertMaterial({ color: 0xe8d8c8, emissive: 0x2a2018 }));
    nail.scale.set(1, 0.45, 1.15);
    nail.position.set(-0.057 + i * 0.03, -0.082, 0.083);
    hand.add(nail);
  }
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.09, 6), skinMat);
  thumb.position.set(0.07, -0.02, 0.03);
  thumb.rotation.z = -0.9;
  thumb.rotation.x = 0.5;
  hand.add(thumb);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.09, 10), sleeveMat);
  cuff.position.set(0, 0.02, -0.09);
  cuff.rotation.x = Math.PI / 2.4;
  hand.add(cuff);
  return hand;
}

function buildRodRig() {
  const rig = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xb07a4e, emissive: 0x2a1a0c });
  const sleeveMat = new THREE.MeshLambertMaterial({ color: 0x2e5f4f });
  const rodMat = new THREE.MeshLambertMaterial({ color: 0x4a3823, emissive: 0x1c1206 });
  const metalMat = new THREE.MeshLambertMaterial({ color: 0xb8c0c8, emissive: 0x333a40 });

  // rod pivot: rotates for cast swing; segments bend under tension
  const pivot = new THREE.Group();
  pivot.position.set(0.34, 1.12, 2.0);
  rig.add(pivot);

  const segLens = [1.18, 1.18, 1.18];
  const segRadii = [0.03, 0.022, 0.014];
  const segs = [];
  let parent = pivot;
  for (let i = 0; i < 3; i++) {
    const joint = new THREE.Group();
    if (i > 0) joint.position.y = segLens[i - 1];
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(segRadii[i], segRadii[i] * 1.25, segLens[i], 8), rodMat);
    cyl.position.y = segLens[i] / 2;
    joint.add(cyl);
    // line guides
    const guide = new THREE.Mesh(new THREE.TorusGeometry(0.035 - i * 0.007, 0.006, 5, 10), metalMat);
    guide.position.set(0, segLens[i] * 0.92, 0.035);
    joint.add(guide);
    parent.add(joint);
    segs.push(joint);
    parent = joint;
  }
  const tipLocal = new THREE.Vector3(0, segLens[2], 0);

  // cork handle below pivot
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.42, 10),
    new THREE.MeshLambertMaterial({ color: 0xc9a06a }));
  handle.position.y = -0.18;
  pivot.add(handle);

  // reel body + rotating handle (right hand cranks this)
  const reel = new THREE.Group();
  reel.position.set(0.02, -0.3, 0.09);
  pivot.add(reel);
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12), metalMat);
  spool.rotation.x = Math.PI / 2;
  reel.add(spool);
  const crank = new THREE.Group();
  crank.position.z = 0.045;
  reel.add(crank);
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.016, 0.012), metalMat);
  crankArm.position.x = 0.05;
  crank.add(crankArm);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 8),
    new THREE.MeshLambertMaterial({ color: 0x222222 }));
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0.1, 0, 0.02);
  crank.add(knob);

  // left hand grips above reel, right hand on crank
  const handL = buildHand(skinMat, sleeveMat);
  handL.scale.setScalar(1.35);
  handL.position.set(0.0, 0.06, 0.02);
  handL.rotation.set(0.4, 0.2, 0.15);
  pivot.add(handL);
  const handR = buildHand(skinMat, sleeveMat);
  handR.scale.setScalar(1.35);
  handR.position.set(0.1, -0.3, 0.16);
  handR.rotation.set(0.9, -0.3, 0.4);
  pivot.add(handR);

  // forearms reaching from the bottom of the frame
  function arm(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, len, 10), sleeveMat);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  }
  const armL = arm(new THREE.Vector3(-0.42, 0.1, 2.95), new THREE.Vector3(0.32, 1.1, 2.04));
  const armR = arm(new THREE.Vector3(1.0, 0.05, 3.0), new THREE.Vector3(0.46, 0.86, 2.18));
  rig.add(armL, armR);

  return { rig, pivot, segs, crank, handR, tipLocal, segLens };
}

// --- scene assembly ----------------------------------------------------------
export function createScene(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: opts.antialias !== false,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(VIEW_W, VIEW_H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, VIEW_W / VIEW_H, 0.1, 600);
  camera.position.set(0, 1.72, 3.1);
  camera.lookAt(0, 0.55, -24);

  const hemi = new THREE.HemisphereLight(0x33507a, 0x0a1a2c, 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xbcd8ff, 0.9);
  scene.add(sun);
  const lamp = new THREE.PointLight(0xffc46b, 2.2, 30, 1.6);
  lamp.position.set(0.7, 2.9, 2.4);
  scene.add(lamp);
  // petromaks pool of light on the water in front of the deck
  const lampSpot = new THREE.SpotLight(0xffc46b, 90, 45, 0.75, 0.65, 1.4);
  lampSpot.position.set(0.7, 3.1, 2.6);
  lampSpot.target.position.set(-0.3, 0, -7);
  scene.add(lampSpot, lampSpot.target);
  // Light layers: the big water surface only takes hemisphere +
  // directional light (cheap fragment cost); lamp lights live on
  // layer 1 and touch foreground objects (hands, rod, fish, deck).
  lamp.layers.set(1);
  lampSpot.layers.set(1);
  camera.layers.enable(1);
  scene.fog = new THREE.Fog(0x0a2c4e, 30, 160);

  // sky dome with 3-stop gradient shader
  const skyUniforms = {
    top: { value: new THREE.Color('#04102e') },
    mid: { value: new THREE.Color('#0a2a52') },
    bot: { value: new THREE.Color('#1c5a80') },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(320, 24, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP;' +
        'void main(){ float h = clamp(normalize(vP).y * 1.6 + 0.12, 0.0, 1.0);' +
        'vec3 c = h < 0.5 ? mix(bot, mid, h * 2.0) : mix(mid, top, (h - 0.5) * 2.0);' +
        'c += bot * pow(1.0 - h, 5.0) * 0.55;' +
        'gl_FragColor = vec4(c, 1.0); }',
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // stars (bagan night)
  const starGeo = new THREE.BufferGeometry();
  {
    const pos = [];
    for (let i = 0; i < 420; i++) {
      const az = hash01(i * 3 + 1) * Math.PI * 2;
      const el = 0.12 + hash01(i * 3 + 2) * 1.25;
      const r = 290;
      pos.push(Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r - 40);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xdceaff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false,
  }));
  scene.add(stars);

  // celestial body: disc + glow sprite
  const glowTex = makeGlowTexture();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(7, 24),
    new THREE.MeshBasicMaterial({ color: 0xf4f7ff, fog: false }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xcfe0ff, transparent: true, opacity: 0.85, fog: false, depthWrite: false,
  }));
  glow.scale.setScalar(46);
  scene.add(disc, glow);

  // water
  const waterGeo = new THREE.PlaneGeometry(260, 190, 58, 42);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBase = waterGeo.attributes.position.array.slice();
  // Cheap custom water shader: gradient + one sun specular +
  // sparkle + manual fog. Far lighter per pixel than full Phong
  // lighting, which matters on software rasterizers.
  const waterUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color('#0d3d63') },
    uDeep: { value: new THREE.Color('#06223d') },
    uSunColor: { value: new THREE.Color('#bcd8ff') },
    uSunDir: { value: new THREE.Vector3(-0.3, 0.37, -0.87).normalize() },
    uFogColor: { value: new THREE.Color('#0a2c4e') },
    uFogNear: { value: 30 },
    uFogFar: { value: 160 },
  };
  const water = new THREE.Mesh(waterGeo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: waterUniforms,
    vertexShader:
      'varying vec3 vW; varying vec3 vN;' +
      'void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;' +
      ' vN = normalize(mat3(modelMatrix) * normal);' +
      ' gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader:
      'uniform float uTime; uniform vec3 uColor; uniform vec3 uDeep;' +
      'uniform vec3 uSunColor; uniform vec3 uSunDir;' +
      'uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;' +
      'varying vec3 vW; varying vec3 vN;' +
      'void main(){' +
      ' vec3 V = normalize(cameraPosition - vW);' +
      ' vec3 N = normalize(vN);' +
      ' float fres = pow(1.0 - max(dot(V, N), 0.0), 2.0);' +
      ' vec3 base = mix(uDeep, uColor, 0.45 + 0.55 * fres);' +
      ' vec3 R = reflect(-uSunDir, N);' +
      ' float spec = pow(max(dot(R, V), 0.0), 130.0);' +
      ' float specSoft = pow(max(dot(R, V), 0.0), 22.0);' +
      ' float sparkle = 0.78 + 0.22 * sin(vW.x * 47.0 + uTime * 3.0 + vW.z * 31.0) * sin(vW.z * 43.0 - uTime * 2.3 + vW.x * 17.0);' +
      ' float shimmer = max(sin(vW.x * 3.1 + uTime * 1.4) * sin(vW.z * 2.7 - uTime * 1.1), 0.0);' +
      ' vec3 col = base + uSunColor * (spec * sparkle * 0.85 + specSoft * 0.13 + shimmer * 0.045);' +
      ' float dist = length(cameraPosition - vW);' +
      ' float fogK = smoothstep(uFogNear, uFogFar, dist);' +
      ' col = mix(col, uFogColor, fogK);' +
      ' gl_FragColor = vec4(col, 0.9); }',
  }));
  water.position.set(0, 0, -55);
  water.renderOrder = 3;
  scene.add(water);

  // warm lamp pool on the near water (additive glow plane — the
  // cheap stand-in for a spotlight on the surface)
  const lampPool = new THREE.Mesh(new THREE.PlaneGeometry(11, 9),
    new THREE.MeshBasicMaterial({
      map: glowTex, color: 0xffc46b, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  lampPool.rotation.x = -Math.PI / 2;
  lampPool.position.set(-0.3, 0.06, -5.5);
  lampPool.renderOrder = 4;
  scene.add(lampPool);

  // deep floor so transparent water never shows void; kept small
  // (only under the near field) to save a full-screen draw layer
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 70),
    new THREE.MeshBasicMaterial({ color: 0x06223d }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -2.6, -30);
  scene.add(floor);

  // silhouettes per place
  const silhouettes = {};
  function silhouetteGroup(kind, color) {
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, fog: false });
    if (kind === 'island') {
      const a = new THREE.Mesh(new THREE.ConeGeometry(46, 9, 7), mat);
      a.position.set(-72, 1.5, -150); a.scale.z = 0.4;
      const b = new THREE.Mesh(new THREE.ConeGeometry(30, 6, 7), mat);
      b.position.set(66, 1, -140); b.scale.z = 0.4;
      grp.add(a, b);
    } else if (kind === 'volcano') {
      const v = new THREE.Mesh(new THREE.ConeGeometry(52, 34, 9), mat);
      v.position.set(-38, 10, -160);
      const v2 = new THREE.Mesh(new THREE.ConeGeometry(34, 18, 8), mat);
      v2.position.set(58, 5, -150);
      grp.add(v, v2);
      // smoke plume: deterministic rising points
      const smokeGeo = new THREE.BufferGeometry();
      const pos = new Float32Array(60 * 3);
      smokeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({
        color: 0xcfc4d8, size: 3.2, transparent: true, opacity: 0.5, depthWrite: false,
      }));
      smoke.userData.isSmoke = true;
      grp.add(smoke);
    } else {
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (26 + hash01(i * 5) * 70);
        const z = -62 - hash01(i * 7) * 46;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 5, 6), mat);
        trunk.position.set(x, 1.6, z);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(4.5 + hash01(i * 11) * 2.5, 6, 7), mat);
        crown.position.set(x, 6, z);
        grp.add(trunk, crown);
      }
    }
    grp.visible = false;
    scene.add(grp);
    return grp;
  }

  // deck strip (bottom foreground only — no hut, no roof)
  const deck = new THREE.Group();
  const plankTex = makePlankTexture();
  plankTex.repeat.set(3, 1);
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(9, 0.22, 2.6),
    new THREE.MeshLambertMaterial({ map: plankTex }));
  deckMesh.position.set(0, 0.34, 2.2);
  deck.add(deckMesh);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 0.24),
    new THREE.MeshLambertMaterial({ color: 0x4a341f }));
  edge.position.set(0, 0.2, 0.95);
  deck.add(edge);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.26, 12),
    new THREE.MeshLambertMaterial({ color: 0x8a4a2a }));
  bucket.position.set(-1.15, 0.58, 1.6);
  deck.add(bucket);
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 7, 16),
    new THREE.MeshLambertMaterial({ color: 0xb89a68 }));
  rope.rotation.x = Math.PI / 2;
  rope.position.set(1.25, 0.48, 1.7);
  deck.add(rope);
  deck.traverse((o) => o.layers.enable(1));
  scene.add(deck);

  // rod rig
  const rod = buildRodRig();
  rod.rig.traverse((o) => o.layers.enable(1));
  scene.add(rod.rig);

  // bobber + bait
  const bobber = new THREE.Group();
  const bobTop = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0xe23b2e, emissive: 0x400a06 }));
  bobTop.position.y = 0.02;
  const bobBot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0xf2f2f2, emissive: 0x333333 }));
  bobBot.position.y = -0.03;
  bobber.add(bobTop, bobBot);
  bobber.traverse((o) => o.layers.enable(1));
  scene.add(bobber);
  const baitBall = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xd8c8a8, emissive: 0x443a28 }));
  baitBall.layers.enable(1);
  scene.add(baitBall);

  // fishing line (16-point sagging curve)
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({
    color: 0xe8f0f8, transparent: true, opacity: 0.75,
  }));
  line.renderOrder = 4;
  scene.add(line);

  // splash particles (single pool, deterministic spawns)
  const P_COUNT = 360;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P_COUNT * 3), 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0xeaf6ff, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  particles.renderOrder = 5;
  scene.add(particles);

  // ripple rings
  const rings = [];
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xdff2ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 4;
    scene.add(ring);
    rings.push(ring);
  }

  // fish shadow blob on the surface
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.7, 18),
    new THREE.MeshBasicMaterial({ color: 0x02101e, transparent: true, opacity: 0.4, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 4;
  scene.add(shadow);

  // ambient + hooked fish slots (rebuilt when species changes)
  let hooked = null;
  let hookedName = '';
  const ambient = [];
  let ambientKey = '';

  let currentPlace = '';
  function applyPlace(place) {
    if (place.id === currentPlace) return;
    currentPlace = place.id;
    const s = place.scene;
    skyUniforms.top.value.set(s.skyTop);
    skyUniforms.mid.value.set(s.skyMid);
    skyUniforms.bot.value.set(s.skyBot);
    scene.fog.color.set(s.fog);
    scene.fog.near = s.fogNear;
    scene.fog.far = s.fogFar;
    hemi.color.set(s.hemiSky);
    hemi.groundColor.set(s.hemiGround);
    hemi.intensity = s.hemiIntensity;
    sun.color.set(s.sunColor);
    sun.intensity = s.sunIntensity;
    sun.position.set(s.sunPos[0], s.sunPos[1], s.sunPos[2]);
    lamp.color.set(s.lampColor);
    lamp.intensity = s.lampIntensity;
    lampSpot.color.set(s.lampColor);
    lampSpot.intensity = s.lampIntensity * 42;
    lampPool.material.color.set(s.lampColor);
    lampPool.material.opacity = Math.min(0.34, s.lampIntensity * 0.16);
    waterUniforms.uColor.value.set(s.water);
    waterUniforms.uDeep.value.set(s.waterDeep);
    waterUniforms.uSunColor.value.set(s.sunColor);
    waterUniforms.uSunDir.value.set(s.sunPos[0], s.sunPos[1], s.sunPos[2]).normalize();
    waterUniforms.uFogColor.value.set(s.fog);
    waterUniforms.uFogNear.value = s.fogNear;
    waterUniforms.uFogFar.value = s.fogFar;
    floor.material.color.set(s.waterDeep);
    stars.visible = s.stars;
    const yMul = s.celestial === 'moon' ? 3.1 : s.celestial === 'palesun' ? 2.2 : 2.6;
    disc.position.set(s.sunPos[0] * 3.2, s.sunPos[1] * yMul, -280);
    glow.position.copy(disc.position);
    if (s.celestial === 'moon') {
      disc.material.color.set(0xf4f7ff);
      disc.scale.setScalar(1);
      glow.material.color.set(0xcfe0ff);
      glow.material.opacity = 0.8;
    } else if (s.celestial === 'sunset') {
      disc.material.color.set(0xffb060);
      disc.scale.setScalar(1.5);
      glow.material.color.set(0xff9a50);
      glow.material.opacity = 0.9;
    } else {
      disc.material.color.set(0xfff6da);
      disc.scale.setScalar(1.2);
      glow.material.color.set(0xf2ecd0);
      glow.material.opacity = 0.55;
    }
    for (const key of Object.keys(silhouettes)) silhouettes[key].visible = false;
    if (!silhouettes[s.silhouette]) {
      silhouettes[s.silhouette] = silhouetteGroup(s.silhouette, s.silhouetteColor);
    }
    silhouettes[s.silhouette].visible = true;
    ambientKey = '';
  }

  function setSplash(origin, t0, t, count, power, slot) {
    const pos = pGeo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const idx = (slot * 60 + i) % P_COUNT;
      const age = t - t0;
      if (age < 0 || age > 0.75) {
        pos[idx * 3 + 1] = -50;
        continue;
      }
      const h1 = hash01(idx * 3 + 1);
      const h2 = hash01(idx * 3 + 2);
      const h3 = hash01(idx * 3 + 3);
      const ang = h1 * Math.PI * 2;
      const spd = (0.6 + h2 * 1.6) * power;
      const vx = Math.cos(ang) * spd * 0.55;
      const vz = Math.sin(ang) * spd * 0.55;
      const vy = (1.6 + h3 * 2.4) * power;
      pos[idx * 3] = origin.x + vx * age;
      pos[idx * 3 + 1] = Math.max(0.02, origin.y + vy * age - 4.4 * age * age);
      pos[idx * 3 + 2] = origin.z + vz * age;
    }
  }

  function clearParticles() {
    const pos = pGeo.attributes.position.array;
    for (let i = 0; i < P_COUNT; i++) pos[i * 3 + 1] = -50;
  }
  clearParticles();

  const tipWorld = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  const bobPos = new THREE.Vector3();

  function updateRig(g, t) {
    const pivot = rod.pivot;
    // base pose: rod angled forward over the water
    let rotX = -0.7;
    let rotZ = 0.18;
    let bend = 0.04;

    if (g.phase === 'cast') {
      // wind-up grows with the power meter, hands pull the rod back
      const k = g.castPower / 100;
      rotX = -0.7 + k * 1.05;
      rotZ = 0.18 + k * 0.14;
      bend = 0.04 + k * 0.12;
    } else if (g.phase === 'wait' && g.phaseT < 0.85) {
      // swing: fast forward whip then follow-through settle
      const k = g.phaseT / 0.85;
      if (k < 0.32) {
        rotX = lerp(0.35, -1.28, easeOutCubic(k / 0.32));
      } else {
        rotX = lerp(-1.28, -0.7, easeInOut((k - 0.32) / 0.68));
      }
      bend = 0.04 + Math.sin(k * Math.PI) * 0.2;
    } else if (g.phase === 'reel') {
      const pull = g.fish && g.fish.pulling ? 1 : 0.35;
      rotX = -0.7 - g.tension * 0.0022 * pull + Math.sin(t * 3.1) * 0.012;
      bend = 0.05 + (g.tension / 100) * 0.42 * pull;
    } else if (g.phase === 'caught') {
      rotX = -0.55;
      bend = 0.06;
    } else {
      rotX = -0.7 + Math.sin(t * 0.9) * 0.014;
      rotZ = 0.18 + Math.sin(t * 0.7) * 0.008;
    }
    pivot.rotation.set(rotX, 0, rotZ);
    // progressive bend: tip segment bends most
    rod.segs[0].rotation.x = bend * 0.35;
    rod.segs[1].rotation.x = bend * 0.6;
    rod.segs[2].rotation.x = bend * 0.9;
    // right hand cranks while reeling
    if (g.phase === 'reel' && g.reeling) {
      rod.crank.rotation.z = -t * 14;
    } else {
      rod.crank.rotation.z = -t * 0.6;
    }
    rod.handR.position.y = -0.3 + Math.sin(rod.crank.rotation.z) * 0.02;
    pivot.updateMatrixWorld(true);
    tipWorld.copy(rod.tipLocal).applyMatrix4(rod.segs[2].matrixWorld);
  }

  function castTarget(g) {
    const dist = 7 + (g.castPower / 100) * 9;
    return new THREE.Vector3(-0.4 + (g.castPower / 100) * 0.5, 0, -dist);
  }

  function updateBobberAndBait(g, t) {
    const target = castTarget(g);
    bobPos.copy(target);
    bobPos.y = waveHeight(target.x, target.z, t) + 0.03;
    if (g.phase === 'idle' || g.phase === 'cast') {
      // bait hangs from the rod tip
      baitBall.visible = true;
      baitBall.position.set(tipWorld.x, tipWorld.y - 0.55 - Math.sin(t * 2) * 0.03, tipWorld.z);
      bobber.visible = false;
      targetPos.copy(baitBall.position);
    } else if (g.phase === 'wait' && g.phaseT < 0.75) {
      // bait in flight along the cast parabola, bobber riding with it
      const k = g.phaseT / 0.75;
      const from = new THREE.Vector3(tipWorld.x, tipWorld.y, tipWorld.z);
      baitBall.visible = true;
      bobber.visible = true;
      baitBall.position.lerpVectors(from, target, easeOutCubic(k));
      baitBall.position.y += Math.sin(k * Math.PI) * 1.6;
      bobber.position.copy(baitBall.position);
      bobber.position.y += 0.09;
      targetPos.copy(baitBall.position);
    } else if (g.phase === 'wait' || g.phase === 'bite') {
      baitBall.visible = false;
      bobber.visible = true;
      if (g.phase === 'bite') {
        bobPos.y -= 0.09 + Math.sin(t * 26) * 0.02;
      }
      bobber.position.copy(bobPos);
      bobber.rotation.x = Math.sin(t * 2.2) * 0.18;
      targetPos.copy(bobPos);
    } else {
      baitBall.visible = false;
      bobber.visible = false;
    }
  }

  function updateLine(g) {
    const pos = lineGeo.attributes.position.array;
    const end = (g.phase === 'reel' && g.fish) || g.phase === 'caught' ? targetPos : targetPos;
    const midX = (tipWorld.x + end.x) / 2;
    const midZ = (tipWorld.z + end.z) / 2;
    const sag = g.phase === 'reel' ? 0.05 : 0.35;
    const midY = Math.min(tipWorld.y, end.y) + (Math.abs(tipWorld.y - end.y)) * 0.25 - sag;
    for (let i = 0; i < 16; i++) {
      const k = i / 15;
      const a = (1 - k) * (1 - k);
      const b = 2 * (1 - k) * k;
      const c = k * k;
      pos[i * 3] = a * tipWorld.x + b * midX + c * end.x;
      pos[i * 3 + 1] = a * tipWorld.y + b * midY + c * end.y;
      pos[i * 3 + 2] = a * tipWorld.z + b * midZ + c * end.z;
    }
    lineGeo.attributes.position.needsUpdate = true;
    line.visible = g.screen === 'play';
  }

  function ensureHookedFish(g) {
    const name = g.fish ? g.fish.sp.name : (g.lastCatch ? g.lastCatch.sp.name : '');
    if (name === hookedName) return;
    hookedName = name;
    if (hooked) {
      scene.remove(hooked.root);
      hooked.dispose();
      hooked = null;
    }
    if (name) {
      const sp = g.fish ? g.fish.sp : g.lastCatch.sp;
      const weight = g.fish ? g.fish.weight : g.lastCatch.weight;
      const scale = clamp(0.95 + Math.cbrt(weight) * 0.78, 0.95, 2.7);
      hooked = buildFishSprite(sp, scale);
      hooked.root.renderOrder = 2;
      scene.add(hooked.root);
    }
  }

  function updateHookedFish(g, t) {
    ensureHookedFish(g);
    shadow.visible = false;
    if (!hooked) return;
    const f = hooked;
    if (g.phase === 'wait' || g.phase === 'bite') {
      // illustrated fish circles under the bobber, closing in;
      // heading follows the circle tangent, tinted by depth
      const target = castTarget(g);
      const ang = t * 1.1;
      const r = g.phase === 'bite' ? 0.35 : 1.1;
      const x = target.x + Math.cos(ang) * r;
      const z = target.z + Math.sin(ang) * r;
      const y = waveHeight(x, z, t) - (g.phase === 'bite' ? 0.1 : 0.34);
      f.root.position.set(x, y, z);
      f.root.rotation.set(0, Math.atan2(-Math.cos(ang), -Math.sin(ang)), 0);
      f.body.rotation.z = Math.sin(t * 2) * 0.07;
      f.animate(t, 0.95, 0.95, 0);
      f.setSubmerged(g.phase === 'bite' ? 0.3 : 0.65);
      f.setMouth(g.phase === 'bite' ? 1 : 0.15);
      shadow.visible = true;
      shadow.position.set(x, waveHeight(x, z, t) + 0.02, z);
      shadow.scale.setScalar(f.L * 0.62);
      shadow.material.opacity = 0.34;
      targetPos.copy(bobPos);
    } else if (g.phase === 'reel' && g.fish) {
      const fish = g.fish;
      const distK = clamp(fish.dist / 48, 0, 1);
      const z = lerp(0.6, -15, distK);
      const sway = Math.sin(g.phaseT * 2.3) * (fish.pulling ? 1.5 : 0.7);
      // keep the fish left of the rod so the fight reads clearly
      const x = sway * 0.72 - 2.2 + distK * -0.3;
      // jump arcs once the fish is close; nose follows the curve
      const period = Math.max(1.3, 2.7 - fish.fightEff * 0.13);
      const cycle = (g.phaseT % period) / period;
      let y = waveHeight(x, z, t) - 0.22;
      let pitch = Math.sin(t * 3.2) * 0.07;
      let jumping = false;
      if (fish.dist < 30 && cycle < 0.5) {
        const jk = cycle / 0.5;
        const height = 0.85 + fish.weight * 0.15;
        y = Math.sin(jk * Math.PI) * height;
        pitch = Math.cos(jk * Math.PI) * 0.8;
        jumping = true;
        const splashT0 = g.phaseT - cycle * period;
        setSplash(new THREE.Vector3(x, 0.05, z), splashT0, g.phaseT, 34, 1, 0);
        setSplash(new THREE.Vector3(x, 0.05, z), splashT0 + period * 0.5, g.phaseT, 26, 0.8, 1);
      }
      f.root.position.set(x, y, z);
      // broadside to the camera so the illustration reads,
      // swinging side to side as it fights
      f.root.rotation.set(0, 0.16 + Math.sin(g.phaseT * 2.3) * 0.2, 0);
      f.body.rotation.z = pitch;
      f.animate(t, 1.6, 1.3, fish.pulling ? 1 : 0.4);
      f.setSubmerged(jumping ? 0 : 0.4);
      f.setMouth(fish.pulling ? 1 : 0.4);
      shadow.visible = true;
      shadow.position.set(x, waveHeight(x, z, t) + 0.02, z);
      shadow.scale.setScalar(f.L * 0.66);
      shadow.material.opacity = jumping ? 0.2 : 0.4;
      f.mouthWorld(targetPos);
    } else if (g.phase === 'caught' && g.lastCatch) {
      // fish arcs from the water onto the deck, then flops
      const k = clamp(g.phaseT / 0.8, 0, 1);
      const from = new THREE.Vector3(0, 0.1, -1.2);
      const to = new THREE.Vector3(-0.15, 0.62, 1.9);
      f.root.position.lerpVectors(from, to, easeOutCubic(k));
      f.root.position.y += Math.sin(k * Math.PI) * 1.1;
      f.root.rotation.set(0, 0.5, 0);
      if (k >= 1) {
        const flop = Math.exp(-(g.phaseT - 0.8) * 1.6);
        f.body.rotation.z = Math.sin(g.phaseT * 14) * 0.3 * flop;
        f.body.rotation.x = -0.45 + Math.sin(g.phaseT * 14 + 1) * 0.18 * flop;
        f.root.position.y = 0.62 + Math.abs(Math.sin(g.phaseT * 14)) * 0.06 * flop;
      } else {
        f.body.rotation.z = Math.sin(k * Math.PI) * 0.55;
        f.body.rotation.x = -0.2;
      }
      f.animate(t, 1.9, 1.35, 0.8);
      f.setSubmerged(0);
      f.setMouth(0.85);
      targetPos.copy(f.root.position);
      setSplash(new THREE.Vector3(0, 0.05, -1.2), 0, g.phaseT, 30, 1.1, 2);
    } else {
      f.root.visible = false;
      return;
    }
    f.root.visible = g.screen === 'play';
  }

  function updateAmbient(g, t, place) {
    const key = `${place.id}:${g.profile.options.quality}`;
    if (key !== ambientKey) {
      ambientKey = key;
      for (const a of ambient) {
        scene.remove(a.f.root);
        a.f.dispose();
        scene.remove(a.sh);
        a.sh.geometry.dispose();
      }
      ambient.length = 0;
      const count = g.profile.options.quality === 'low' ? 2 : 4;
      const pool = place.species.filter((s) => s.depth <= 1);
      for (let i = 0; i < count; i++) {
        const sp = pool[Math.floor(hash01(i * 19 + 3) * pool.length)];
        const f = buildFishSprite(sp, 0.55 + hash01(i * 23) * 0.32);
        f.root.renderOrder = 2;
        scene.add(f.root);
        const sh = new THREE.Mesh(new THREE.CircleGeometry(0.7, 16),
          new THREE.MeshBasicMaterial({ color: 0x02101e, transparent: true, opacity: 0.28, depthWrite: false }));
        sh.rotation.x = -Math.PI / 2;
        sh.renderOrder = 4;
        sh.scale.set(f.L * 0.7, f.L * 0.3, 1);
        scene.add(sh);
        ambient.push({ f, sh, lane: -7 - i * 3.4, speed: 0.5 + hash01(i * 29) * 0.5, off: hash01(i * 31) * 20 });
      }
    }
    for (let i = 0; i < ambient.length; i++) {
      const a = ambient[i];
      const x = Math.sin(t * a.speed * 0.35 + a.off) * 11;
      const dir = Math.cos(t * a.speed * 0.35 + a.off) >= 0 ? 1 : -1;
      const z = a.lane + Math.sin(t * 0.4 + a.off) * 0.8;
      const wy = waveHeight(x, z, t);
      a.f.root.position.set(x, wy - 0.16, z);
      a.f.root.rotation.set(0, dir > 0 ? 0 : Math.PI, 0);
      a.f.body.rotation.z = Math.sin(t * 1.3 + a.off) * 0.05;
      a.f.animate(t + a.off, 0.95, 0.9, 0);
      a.f.setSubmerged(0.5);
      a.sh.position.set(x, wy + 0.02, z);
      const vis = g.screen === 'play' || g.screen === 'menu';
      a.f.root.visible = vis;
      a.sh.visible = vis;
    }
  }

  function updateWater(t) {
    waterUniforms.uTime.value = t;
    const pos = waterGeo.attributes.position.array;
    const nor = waterGeo.attributes.normal.array;
    for (let i = 0; i < pos.length; i += 3) {
      const x = waterBase[i];
      const z = waterBase[i + 2];
      pos[i + 1] = waveHeight(x, z - 55, t);
      waveNormal(x, z - 55, t, nor, i);
    }
    waterGeo.attributes.position.needsUpdate = true;
    waterGeo.attributes.normal.needsUpdate = true;
  }

  function updateRings(g, t) {
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      let cx = 0; let cz = 0; let age = -1;
      if (i === 0 && (g.phase === 'wait' || g.phase === 'bite')) {
        const target = castTarget(g);
        cx = target.x; cz = target.z;
        age = (t * 0.7) % 1;
      } else if (i >= 1 && ambient[i - 1]) {
        const a = ambient[i - 1];
        cx = a.f.root.position.x; cz = a.f.root.position.z;
        age = (t * 0.5 + a.off) % 1;
      }
      if (age < 0) { ring.material.opacity = 0; continue; }
      ring.position.set(cx, waveHeight(cx, cz, t) + 0.03, cz);
      const s = 0.3 + age * 1.6;
      ring.scale.set(s, s, 1);
      ring.material.opacity = (1 - age) * 0.4;
    }
  }

  function updateSmoke(t) {
    const grp = silhouettes.volcano;
    if (!grp || !grp.visible) return;
    for (const child of grp.children) {
      if (!child.userData.isSmoke) continue;
      const pos = child.geometry.attributes.position.array;
      for (let i = 0; i < 60; i++) {
        const life = (t * 0.08 + hash01(i * 7)) % 1;
        pos[i * 3] = -38 + Math.sin(life * 5 + i) * 2 + life * 9;
        pos[i * 3 + 1] = 27 + life * 16;
        pos[i * 3 + 2] = -160;
      }
      child.geometry.attributes.position.needsUpdate = true;
    }
  }

  function render(g, t, place) {
    applyPlace(place);
    clearParticles();
    updateWater(t);
    // gentle camera breathing, stronger while fighting a fish
    const fightK = g.phase === 'reel' ? 1 : 0.35;
    camera.position.x = Math.sin(t * 0.5) * 0.05 * fightK;
    camera.position.y = 1.72 + Math.sin(t * 0.8) * 0.03 * fightK;
    camera.lookAt(0, 0.55, -24);
    updateRig(g, t);
    updateBobberAndBait(g, t);
    updateHookedFish(g, t);
    updateAmbient(g, t, place);
    updateLine(g);
    updateRings(g, t);
    updateSmoke(t);
    if (g.phase === 'wait' && g.phaseT >= 0.72 && g.phaseT < 1.6) {
      const target = castTarget(g);
      setSplash(new THREE.Vector3(target.x, 0.05, target.z), 0.72, g.phaseT, 26, 0.8, 3);
    }
    if (g.phase === 'bite') {
      setSplash(new THREE.Vector3(bobPos.x, 0.05, bobPos.z), (t * 2.2) % 0.45, 0.45, 18, 0.7, 4);
    }
    pGeo.attributes.position.needsUpdate = true;
    rod.rig.visible = g.screen === 'play';
    bobber.visible = bobber.visible && g.screen === 'play';
    baitBall.visible = baitBall.visible && g.screen === 'play';
    renderer.render(scene, camera);
  }

  return { render, renderer, camera, scene };
}
