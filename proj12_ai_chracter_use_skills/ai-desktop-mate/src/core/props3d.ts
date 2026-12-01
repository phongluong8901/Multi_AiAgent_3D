import * as THREE from 'three';
import { scene } from './scene';
import { appState } from './state';
import { createCloneMicroDuckMesh } from '../characters/microduck/microduckModel';
import { buildCostumeAttachmentsForClone } from '../characters/accessories3d';

export type ActionProp3DId =
  | 'prop_books'
  | 'prop_pipe'
  | 'prop_question'
  | 'prop_exclamation'
  | 'prop_lightbulb'
  | 'prop_coffee'
  | 'prop_zzz'
  | 'prop_magnifier'
  | 'prop_music'
  | 'prop_trophy'
  | 'prop_hearts'
  | 'prop_hologram'
  | 'prop_dumbbell'
  | 'prop_camera_flash'
  | 'prop_crown_aura'
  | 'prop_lightning_aura'
  | 'prop_magic_circle'
  | 'prop_hammer'
  | 'prop_envelope'
  | 'prop_easel'
  | 'prop_multiverse_ducks'
  | 'prop_element_sphere'
  | 'prop_captain_endgame'
  | 'prop_thor_endgame'
  | 'prop_spiderman_web'
  | 'prop_ironman_snap'
  | 'prop_santa_duck_sleigh';

interface ActiveActionProp {
  id: ActionProp3DId;
  root: THREE.Group;
  life: number;
  duration: number;
  followFacing: boolean;
  onUpdate: (t: number, progress: number) => void;
}

const MAX_ACTIVE_PROPS = 2;
const activeProps: ActiveActionProp[] = [];

function disposeObjectTree(root: THREE.Object3D) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
      if (obj.geometry) geos.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => mats.add(m));
      } else if (obj.material) {
        mats.add(obj.material);
      }
    }
  });
  mats.forEach((m) => {
    const anyM = m as THREE.MeshBasicMaterial;
    if (anyM.map) textures.add(anyM.map);
  });
  textures.forEach((tx) => tx.dispose());
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

function buildBooksProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const colors = [0x4f46e5, 0x10b981, 0xf59e0b];
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 });
  const ribbonMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const books: Array<{ grp: THREE.Group; baseA: number; leftCover?: THREE.Group; rightCover?: THREE.Group }> = [];

  const angles = [-0.85, 0, 0.85];
  for (let i = 0; i < 3; i++) {
    const coverMat = new THREE.MeshStandardMaterial({
      color: colors[i],
      roughness: 0.42,
      metalness: 0.14,
    });
    const grp = new THREE.Group();

    if (i === 1) {
      // Cuốn ở giữa hé mở lật trang nhẹ
      const spine = new THREE.Mesh(new THREE.BoxGeometry(3.2, 22, 3.2), coverMat);
      grp.add(spine);

      const leftPivot = new THREE.Group();
      leftPivot.position.x = -1.2;
      const lCover = new THREE.Mesh(new THREE.BoxGeometry(15, 22, 1.4), coverMat);
      lCover.position.set(-7.5, 0, 0);
      const lPages = new THREE.Mesh(new THREE.BoxGeometry(13.6, 20.4, 2.2), pageMat);
      lPages.position.set(-6.8, 0, 1.6);
      leftPivot.add(lCover, lPages);

      const rightPivot = new THREE.Group();
      rightPivot.position.x = 1.2;
      const rCover = new THREE.Mesh(new THREE.BoxGeometry(15, 22, 1.4), coverMat);
      rCover.position.set(7.5, 0, 0);
      const rPages = new THREE.Mesh(new THREE.BoxGeometry(13.6, 20.4, 2.2), pageMat);
      rPages.position.set(6.8, 0, 1.6);
      rightPivot.add(rCover, rPages);

      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 18, 0.5), ribbonMat);
      ribbon.position.set(0, -3, 2.2);
      grp.add(leftPivot, rightPivot, ribbon);
      root.add(grp);
      books.push({ grp, baseA: angles[i], leftCover: leftPivot, rightCover: rightPivot });
    } else {
      const coverFront = new THREE.Mesh(new THREE.BoxGeometry(16, 22, 1.3), coverMat);
      coverFront.position.z = 2.6;
      const coverBack = new THREE.Mesh(new THREE.BoxGeometry(16, 22, 1.3), coverMat);
      coverBack.position.z = -2.6;
      const spine = new THREE.Mesh(new THREE.BoxGeometry(2.2, 22.2, 6.4), coverMat);
      spine.position.x = -7.6;
      const pages = new THREE.Mesh(new THREE.BoxGeometry(14.4, 20.4, 4.2), pageMat);
      pages.position.x = 0.4;
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(1.3, 6, 0.6), ribbonMat);
      ribbon.position.set(3, -12.5, 0);
      grp.add(coverFront, coverBack, spine, pages, ribbon);
      grp.rotation.z = (i === 0 ? 1 : -1) * 0.22;
      root.add(grp);
      books.push({ grp, baseA: angles[i] });
    }
  }

  return (t) => {
    const orbitSpin = Math.sin(t * 1.1) * 0.28;
    books.forEach((b, idx) => {
      const a = b.baseA + orbitSpin;
      const radius = idx === 1 ? 58 : 64;
      const heightBase = idx === 1 ? 114 : 128;
      b.grp.position.set(
        Math.sin(a) * radius,
        heightBase + Math.sin(t * 2.8 + idx * 1.4) * 6,
        Math.cos(a) * 34 + 18
      );
      b.grp.rotation.y = a * 0.65 + (idx !== 1 ? Math.sin(t * 1.6 + idx) * 0.22 : 0);
      if (b.leftCover && b.rightCover) {
        const flap = 0.42 + Math.sin(t * 3.2) * 0.16;
        b.leftCover.rotation.y = flap;
        b.rightCover.rotation.y = -flap;
        b.grp.rotation.x = -0.32;
      }
    });
  };
}

function buildPipeProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const pipeGroup = new THREE.Group();
  pipeGroup.position.set(8, 114, 34);
  pipeGroup.rotation.y = 0.22;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.48, metalness: 0.08 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.2 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.8 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    emissive: 0xf97316,
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });

  const mouthpiece = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 14, 10), stemMat);
  mouthpiece.rotation.x = Math.PI * 0.42;
  mouthpiece.position.set(0, 1, 2);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2.6, 12), brassMat);
  ring.rotation.x = Math.PI * 0.42;
  ring.position.set(0, -1, 8.5);

  const shank = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 10, 10), woodMat);
  shank.rotation.x = Math.PI * 0.46;
  shank.position.set(0, -2.5, 13.5);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 4.2, 12, 14), woodMat);
  bowl.position.set(0, 2.2, 19);

  const ember = new THREE.Mesh(new THREE.SphereGeometry(4.0, 12, 10), emberMat);
  ember.scale.set(1, 0.35, 1);
  ember.position.set(0, 8.0, 19);

  pipeGroup.add(mouthpiece, ring, shank, bowl, ember);
  root.add(pipeGroup);

  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.7 });
  const ringGeo = new THREE.TorusGeometry(4.2, 1.15, 8, 18);
  const puffGeo = new THREE.SphereGeometry(3.8, 10, 8);
  const rings: THREE.Mesh[] = [];
  const puffs: THREE.Mesh[] = [];

  for (let i = 0; i < 5; i++) {
    const rm = new THREE.Mesh(ringGeo, smokeMat.clone());
    rm.rotation.x = Math.PI / 2;
    root.add(rm);
    rings.push(rm);

    const pm = new THREE.Mesh(puffGeo, smokeMat.clone());
    root.add(pm);
    puffs.push(pm);
  }
  smokeMat.dispose();

  return (t) => {
    pipeGroup.rotation.z = Math.sin(t * 2.2) * 0.06;
    emberMat.emissiveIntensity = 0.75 + Math.max(0, Math.sin(t * 3.8)) * 0.65;

    for (let i = 0; i < rings.length; i++) {
      const ph = (t * 0.58 + i / rings.length) % 1;
      const fade = ph < 0.15 ? ph / 0.15 : 1 - (ph - 0.15) / 0.85;
      const sx = 0.45 + ph * 2.2;
      rings[i].position.set(
        8 + Math.sin(t * 2.4 + i * 1.3) * (4 + ph * 9),
        124 + ph * 68,
        52 + Math.cos(t * 1.9 + i) * 4
      );
      rings[i].scale.setScalar(sx);
      rings[i].rotation.y = t * 1.4 + i;
      (rings[i].material as THREE.MeshBasicMaterial).opacity = Math.max(0, fade * 0.72);

      const pph = (t * 0.46 + i / puffs.length + 0.1) % 1;
      const pfade = pph < 0.2 ? pph / 0.2 : 1 - (pph - 0.2) / 0.8;
      puffs[i].position.set(
        10 + Math.cos(t * 2.0 + i * 1.7) * (5 + pph * 11),
        126 + pph * 60,
        50
      );
      puffs[i].scale.setScalar(0.55 + pph * 1.85);
      (puffs[i].material as THREE.MeshBasicMaterial).opacity = Math.max(0, pfade * 0.46);
    }
  };
}

function buildQuestionProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.35,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

  const hook = new THREE.Mesh(new THREE.TorusGeometry(10.5, 3.0, 10, 24, Math.PI * 1.42), cyanMat);
  hook.rotation.z = -Math.PI * 0.22;
  hook.position.set(0, 16, 0);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.5, 8.5, 10), cyanMat);
  stem.position.set(0, 4.5, 0);

  const dot = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 10), glowMat);
  dot.position.set(0, -4.5, 0);

  grp.add(hook, stem, dot);
  root.add(grp);

  return (t) => {
    grp.position.set(Math.sin(t * 2.4) * 4, 186 + Math.abs(Math.sin(t * 3.8)) * 9, 18);
    grp.rotation.z = Math.sin(t * 3.0) * 0.16;
    grp.rotation.y = Math.sin(t * 2.0) * 0.28;
  };
}

function buildExclamationProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.3,
  });
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.75,
  });

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 2.1, 22, 12), redMat);
  bar.position.set(0, 11, 0);

  const dot = new THREE.Mesh(new THREE.SphereGeometry(3.8, 12, 10), goldMat);
  dot.position.set(0, -5, 0);

  const ring = new THREE.Mesh(new THREE.RingGeometry(15, 18.5, 24), ringMat);
  ring.position.set(0, 6, -3);

  grp.add(bar, dot, ring);
  root.add(grp);

  return (t) => {
    const hop = Math.abs(Math.sin(t * 8.5)) * 11;
    grp.position.set(0, 186 + hop, 20);
    grp.rotation.z = Math.sin(t * 14) * 0.08;
    const pulse = 0.85 + Math.abs(Math.sin(t * 6.5)) * 0.45;
    ring.scale.setScalar(pulse);
    ringMat.opacity = Math.max(0.15, 0.85 - (pulse - 0.85));
  };
}

function buildLightbulbProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 });
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

  const globe = new THREE.Mesh(new THREE.SphereGeometry(12.5, 18, 14), glassMat);
  globe.position.y = 8;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 6.2, 6, 14), glassMat);
  neck.position.y = -2;

  const screw = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 5.4, 7.5, 14), baseMat);
  screw.position.y = -8;

  const rays = new THREE.Group();
  rays.position.y = 8;
  const rayGeo = new THREE.ConeGeometry(2.0, 7.5, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = new THREE.Mesh(rayGeo, rayMat);
    r.position.set(Math.cos(a) * 20, Math.sin(a) * 20, 0);
    r.rotation.z = a - Math.PI / 2;
    rays.add(r);
  }

  grp.add(globe, neck, screw, rays);
  root.add(grp);

  return (t) => {
    grp.position.set(0, 192 + Math.sin(t * 3.2) * 5, 16);
    rays.rotation.z = t * 2.2;
    const glow = 0.7 + Math.sin(t * 6.5) * 0.45;
    glassMat.emissiveIntensity = Math.max(0.35, glow);
    rays.scale.setScalar(0.92 + Math.sin(t * 6.5) * 0.14);
  };
}

function buildCoffeeProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const cupGrp = new THREE.Group();
  cupGrp.position.set(58, 92, 22);

  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
  const saucerMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 });
  const coffeeMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.2 });

  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(16, 11, 2.4, 20), saucerMat);
  saucer.position.y = -8;

  const mug = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 9.2, 15, 20), ceramicMat);
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(10.2, 10.2, 1.2, 18), coffeeMat);
  liquid.position.y = 7.1;

  const handle = new THREE.Mesh(new THREE.TorusGeometry(5.5, 1.6, 8, 16, Math.PI), ceramicMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(11.2, 0.5, 0);

  cupGrp.add(saucer, mug, liquid, handle);
  root.add(cupGrp);

  const steamGeo = new THREE.SphereGeometry(2.6, 8, 8);
  const steamBaseMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.6 });
  const wisps: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const w = new THREE.Mesh(steamGeo, steamBaseMat.clone());
    root.add(w);
    wisps.push(w);
  }
  steamBaseMat.dispose();

  return (t) => {
    const bob = Math.sin(t * 2.3) * 4;
    cupGrp.position.set(58, 92 + bob, 22);
    cupGrp.rotation.z = Math.sin(t * 1.8) * 0.06;

    for (let i = 0; i < wisps.length; i++) {
      const ph = (t * 0.52 + i / wisps.length) % 1;
      const fade = ph < 0.18 ? ph / 0.18 : 1 - (ph - 0.18) / 0.82;
      wisps[i].position.set(
        58 + Math.sin(t * 4.2 + i * 1.6) * (3.5 + ph * 6),
        102 + bob + ph * 42,
        22 + Math.cos(t * 3.1 + i) * 3
      );
      wisps[i].scale.setScalar(0.6 + ph * 1.15);
      (wisps[i].material as THREE.MeshBasicMaterial).opacity = Math.max(0, fade * 0.58);
    }
  };
}

function createZLetterMesh(size: number, mat: THREE.Material): THREE.Group {
  const z = new THREE.Group();
  const thick = size * 0.24;
  const barGeo = new THREE.BoxGeometry(size, thick, thick);
  const diagGeo = new THREE.BoxGeometry(size * 1.18, thick, thick);

  const top = new THREE.Mesh(barGeo, mat);
  top.position.y = size * 0.42;
  const bottom = new THREE.Mesh(barGeo, mat);
  bottom.position.y = -size * 0.42;
  const diag = new THREE.Mesh(diagGeo, mat);
  diag.rotation.z = Math.PI * 0.26;

  z.add(top, bottom, diag);
  return z;
}

function buildZzzProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const palette = [0x93c5fd, 0xa5b4fc, 0xe0e7ff];
  const sizes = [10, 13, 16];
  const letters: Array<{ grp: THREE.Group; mat: THREE.MeshBasicMaterial }> = [];

  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: palette[i], transparent: true, opacity: 0.9 });
    const grp = createZLetterMesh(sizes[i], mat);
    root.add(grp);
    letters.push({ grp, mat });
  }

  return (t) => {
    for (let i = 0; i < letters.length; i++) {
      const ph = (t * 0.42 + i / 3) % 1;
      const fade = ph < 0.16 ? ph / 0.16 : 1 - (ph - 0.16) / 0.84;
      letters[i].grp.position.set(
        26 + ph * 34 + Math.sin(t * 2.2 + i) * 4,
        152 + ph * 56,
        24
      );
      letters[i].grp.rotation.z = -0.18 + Math.sin(t * 2.5 + i) * 0.1;
      letters[i].grp.scale.setScalar(0.75 + ph * 0.55);
      letters[i].mat.opacity = Math.max(0, fade * 0.92);
    }
  };
}

function buildMagnifierProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const lensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 });

  const rim = new THREE.Mesh(new THREE.TorusGeometry(15, 2.3, 10, 26), metalMat);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(14.2, 14.2, 1.4, 24), lensMat);
  lens.rotation.x = Math.PI / 2;

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 5, 10), metalMat);
  collar.rotation.z = -0.7;
  collar.position.set(-12, -12, 0);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.0, 20, 10), woodMat);
  handle.rotation.z = -0.7;
  handle.position.set(-20, -20, 0);

  grp.add(rim, lens, collar, handle);
  root.add(grp);

  return (t) => {
    grp.position.set(
      Math.sin(t * 2.5) * 34,
      108 + Math.cos(t * 3.1) * 10,
      46
    );
    grp.rotation.y = Math.sin(t * 2.5) * 0.35;
    grp.rotation.z = Math.sin(t * 1.9) * 0.18;
  };
}

function createMusicNoteMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  const head = new THREE.Mesh(new THREE.SphereGeometry(4.8, 12, 10), mat);
  head.scale.set(1.25, 0.88, 0.88);
  head.rotation.z = 0.35;

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 18, 8), mat);
  stem.position.set(4.2, 9, 0);

  const flag = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.2, 1.8), mat);
  flag.position.set(8.2, 16.5, 0);
  flag.rotation.z = -0.35;

  g.add(head, stem, flag);
  return g;
}

function buildMusicProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const cols = [0x22d3ee, 0xf472b6, 0xfacc15];
  const notes = cols.map((c) => {
    const n = createMusicNoteMesh(c);
    root.add(n);
    return n;
  });

  return (t) => {
    notes.forEach((n, i) => {
      const a = t * 1.8 + i * ((Math.PI * 2) / 3);
      n.position.set(
        Math.cos(a) * 52,
        148 + Math.sin(t * 3.6 + i * 1.9) * 18,
        Math.sin(a) * 24 + 14
      );
      n.rotation.z = Math.sin(t * 4.5 + i) * 0.22;
      n.rotation.y = Math.sin(t * 2.0 + i) * 0.35;
    });
  };
}

function buildTrophyProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.28,
    metalness: 0.82,
    roughness: 0.2,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.55 });
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(18, 6, 14), baseMat);
  plinth.position.y = -13;

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, 10, 12), goldMat);
  stem.position.y = -5.5;

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(12, 5.5, 16, 18), goldMat);
  cup.position.y = 7;

  [-1, 1].forEach((side) => {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(5.5, 1.4, 8, 16, Math.PI), goldMat);
    handle.rotation.z = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    handle.position.set(side * 10.5, 7.5, 0);
    grp.add(handle);
  });

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(4.6, 0), starMat);
  star.position.y = 22;

  grp.add(plinth, stem, cup, star);
  root.add(grp);

  return (t) => {
    grp.position.set(44, 152 + Math.sin(t * 3.0) * 7, 22);
    grp.rotation.y = Math.sin(t * 2.1) * 0.45;
    star.rotation.y = t * 4.2;
    star.position.y = 22 + Math.sin(t * 5.0) * 2.2;
  };
}

function createHeartMesh(colorHex: number): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(0, 3);
  s.bezierCurveTo(0, 6.5, -5.5, 9.5, -9, 6);
  s.bezierCurveTo(-12.5, 2.5, -9, -3.5, 0, -10.5);
  s.bezierCurveTo(9, -3.5, 12.5, 2.5, 9, 6);
  s.bezierCurveTo(5.5, 9.5, 0, 6.5, 0, 3);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 2.6,
    bevelEnabled: true,
    bevelThickness: 0.9,
    bevelSize: 0.7,
    bevelSegments: 2,
  });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    transparent: true,
    opacity: 0.95,
  });
  return new THREE.Mesh(geo, mat);
}

function buildHeartsProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const palette = [0xf43f5e, 0xfb7185, 0xf472b6];
  const hearts = palette.map((c, idx) => {
    const h = createHeartMesh(c);
    h.scale.setScalar(idx === 1 ? 1.15 : 0.9);
    root.add(h);
    return h;
  });

  return (t) => {
    hearts.forEach((h, idx) => {
      const ph = (t * 0.55 + idx * 0.33) % 1;
      const fade = ph < 0.15 ? ph / 0.15 : 1 - (ph - 0.15) / 0.85;
      const angle = t * 2.2 + idx * ((Math.PI * 2) / 3);
      const radius = 30 + ph * 18;
      h.position.set(
        Math.cos(angle) * radius,
        125 + ph * 76,
        Math.sin(angle) * 16 + 22
      );
      h.rotation.y = Math.sin(t * 2.5 + idx) * 0.45;
      h.rotation.z = Math.sin(t * 3.1 + idx) * 0.14;
      const sc = (idx === 1 ? 1.12 : 0.9) * (0.75 + Math.sin(t * 5 + idx) * 0.12);
      h.scale.setScalar(sc);
      (h.material as THREE.MeshStandardMaterial).opacity = Math.max(0.1, fade);
    });
  };
}

function buildHologramProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  grp.position.set(0, 132, 46);

  const panelGeo = new THREE.BoxGeometry(64, 40, 1.2);
  const bgMat = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    transparent: true,
    opacity: 0.24,
  });
  const bgPanel = new THREE.Mesh(panelGeo, bgMat);
  grp.add(bgPanel);

  const edgeMesh = new THREE.LineSegments(
    new THREE.EdgesGeometry(panelGeo),
    new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.92 })
  );
  grp.add(edgeMesh);

  const bars: THREE.Mesh[] = [];
  const barColors = [0x38bdf8, 0x34d399, 0xa855f7];
  const barGeo = new THREE.BoxGeometry(10, 1, 1.6);
  for (let i = 0; i < 3; i++) {
    const bm = new THREE.Mesh(
      barGeo,
      new THREE.MeshBasicMaterial({ color: barColors[i], transparent: true, opacity: 0.88 })
    );
    bm.position.set(-16 + i * 16, -6, 1.2);
    grp.add(bm);
    bars.push(bm);
  }

  const scanLine = new THREE.Mesh(
    new THREE.BoxGeometry(60, 1.8, 1.8),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.85 })
  );
  scanLine.position.set(0, 0, 1.5);
  grp.add(scanLine);

  root.add(grp);

  return (t) => {
    grp.position.set(0, 132 + Math.sin(t * 2.6) * 4, 46);
    grp.rotation.x = -0.14 + Math.sin(t * 2.0) * 0.04;
    bars.forEach((b, i) => {
      const h = 8 + Math.abs(Math.sin(t * 4.5 + i * 1.4)) * 18;
      b.scale.y = h;
      b.position.y = -13 + h * 0.5;
    });
    scanLine.position.y = Math.sin(t * 3.8) * 16;
  };
}

function buildDumbbellMesh(): THREE.Group {
  const g = new THREE.Group();
  const barMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.25 });
  const innerPlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 });

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 22, 10), barMat);
  bar.rotation.z = Math.PI / 2;
  g.add(bar);

  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 3.2, 14), plateMat);
    outer.rotation.z = Math.PI / 2;
    outer.position.x = side * 9.5;
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 2.2, 14), innerPlateMat);
    inner.rotation.z = Math.PI / 2;
    inner.position.x = side * 6.8;
    g.add(outer, inner);
  }
  return g;
}

function buildDumbbellProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const leftDb = buildDumbbellMesh();
  const rightDb = buildDumbbellMesh();
  leftDb.position.set(-42, 98, 18);
  rightDb.position.set(42, 98, 18);
  root.add(leftDb, rightDb);

  return (t) => {
    const liftL = Math.max(0, Math.sin(t * 7.5));
    const liftR = Math.max(0, Math.sin(t * 7.5 + 0.35));
    leftDb.position.set(-42, 94 + liftL * 22, 18 + liftL * 4);
    rightDb.position.set(42, 94 + liftR * 22, 18 + liftR * 4);
    leftDb.rotation.z = 0.14 - liftL * 0.26;
    rightDb.rotation.z = -0.14 + liftR * 0.26;
  };
}

function buildCameraFlashProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.55 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(26, 17, 11), bodyMat);
  const topHump = new THREE.Mesh(new THREE.BoxGeometry(12, 4, 8), silverMat);
  topHump.position.set(0, 10, 0);

  const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 5, 18), silverMat);
  lensRing.rotation.x = Math.PI / 2;
  lensRing.position.set(0, 0, -6.5);

  const lensCore = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 5.5, 16), lensMat);
  lensCore.rotation.x = Math.PI / 2;
  lensCore.position.set(0, 0, -6.8);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });
  const flashRing = new THREE.Mesh(new THREE.RingGeometry(8, 22, 24), flashMat);
  flashRing.position.set(7, 8, -9);

  grp.add(body, topHump, lensRing, lensCore, flashRing);
  root.add(grp);

  return (t) => {
    const orbit = Math.sin(t * 2.1) * 0.35;
    grp.position.set(46 + Math.sin(t * 1.9) * 8, 138 + Math.cos(t * 2.7) * 6, 38);
    grp.rotation.y = 0.55 + orbit;
    grp.rotation.z = Math.sin(t * 3.0) * 0.08;

    const cycle = (t * 1.25) % 1;
    const burst = cycle < 0.26 ? 1 - cycle / 0.26 : 0;
    flashRing.scale.setScalar(0.6 + (1 - burst) * 1.45);
    flashMat.opacity = burst * 0.85;
  };
}

function buildCrownAuraProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const grp = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.2,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(36, 2.2, 10, 32), goldMat);
  halo.rotation.x = Math.PI / 2;
  grp.add(halo);

  const gemColors = [0x38bdf8, 0xfacc15, 0x34d399, 0xf472b6];
  const gems: THREE.Mesh[] = [];
  const gemGeo = new THREE.OctahedronGeometry(5.2, 0);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Mesh(
      gemGeo,
      new THREE.MeshBasicMaterial({ color: gemColors[i] })
    );
    grp.add(g);
    gems.push(g);
  }
  root.add(grp);

  return (t) => {
    grp.position.set(0, 176 + Math.sin(t * 2.8) * 5, 10);
    halo.rotation.z = t * 1.5;
    gems.forEach((g, i) => {
      const a = t * 2.4 + (i * Math.PI) / 2;
      g.position.set(Math.cos(a) * 38, Math.sin(t * 4.2 + i) * 4, Math.sin(a) * 38);
      g.rotation.y = t * 3.8 + i;
    });
  };
}

function buildLightningAuraProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const r1Mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
  const r2Mat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
  const ring1 = new THREE.Mesh(new THREE.RingGeometry(42, 47, 28), r1Mat);
  ring1.rotation.x = -Math.PI / 2;
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(32, 36, 28), r2Mat);
  ring2.rotation.x = -Math.PI / 2;
  root.add(ring1, ring2);

  const boltMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const bolts: THREE.Group[] = [];
  const segGeo = new THREE.BoxGeometry(2.6, 20, 2.6);
  for (let i = 0; i < 5; i++) {
    const bg = new THREE.Group();
    const s1 = new THREE.Mesh(segGeo, boltMat);
    s1.rotation.z = 0.42;
    s1.position.y = 8;
    const s2 = new THREE.Mesh(segGeo, boltMat);
    s2.rotation.z = -0.42;
    s2.position.y = -8;
    bg.add(s1, s2);
    root.add(bg);
    bolts.push(bg);
  }

  return (t) => {
    const ph1 = (t * 1.6) % 1;
    const ph2 = (t * 1.6 + 0.5) % 1;
    ring1.position.set(0, 12 + ph1 * 155, 0);
    ring1.scale.setScalar(0.85 + ph1 * 0.45);
    r1Mat.opacity = (1 - ph1) * 0.85;

    ring2.position.set(0, 12 + ph2 * 155, 0);
    ring2.scale.setScalar(0.85 + ph2 * 0.45);
    r2Mat.opacity = (1 - ph2) * 0.82;

    bolts.forEach((b, i) => {
      const a = t * 5.2 + i * ((Math.PI * 2) / 5);
      b.position.set(
        Math.cos(a) * 48,
        52 + ((i * 28 + t * 90) % 115),
        Math.sin(a) * 26 + 12
      );
      b.rotation.y = a;
      b.visible = Math.sin(t * 28 + i * 1.9) > -0.35;
    });
  };
}

function buildMagicCircleProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x7c3aed,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const circleGroup = new THREE.Group();
  circleGroup.position.set(0, 7, 4);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(62, 2.2, 10, 48), outerMat);
  outerRing.rotation.x = Math.PI / 2;

  const midRing = new THREE.Mesh(new THREE.TorusGeometry(48, 1.4, 8, 40), innerMat);
  midRing.rotation.x = Math.PI / 2;

  const tri1 = new THREE.Mesh(new THREE.TorusGeometry(45, 1.3, 6, 3), outerMat);
  tri1.rotation.x = Math.PI / 2;

  const tri2 = new THREE.Mesh(new THREE.TorusGeometry(45, 1.3, 6, 3), innerMat);
  tri2.rotation.x = Math.PI / 2;
  tri2.rotation.z = Math.PI;

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(44, 52, 138, 24, 1, true), pillarMat);
  pillar.position.y = 69;

  circleGroup.add(outerRing, midRing, tri1, tri2, pillar);
  root.add(circleGroup);

  const runes: THREE.Mesh[] = [];
  const runeGeo = new THREE.OctahedronGeometry(4.6, 0);
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(runeGeo, runeMat);
    root.add(r);
    runes.push(r);
  }

  return (t) => {
    outerRing.rotation.z = t * 1.6;
    midRing.rotation.z = -t * 2.2;
    tri1.rotation.z = t * 1.1;
    tri2.rotation.z = Math.PI - t * 1.1;
    pillarMat.opacity = 0.12 + 0.09 * Math.sin(t * 7.5);
    const pulse = 1 + Math.sin(t * 6.0) * 0.05;
    circleGroup.scale.set(pulse, 1, pulse);

    runes.forEach((r, i) => {
      const a = t * 2.8 + i * ((Math.PI * 2) / 6);
      const cycle = (t * 0.7 + i / 6) % 1;
      const rad = 52 - cycle * 12;
      r.position.set(Math.cos(a) * rad, 14 + cycle * 135, Math.sin(a) * rad + 4);
      r.rotation.x = t * 3.5 + i;
      r.rotation.y = t * 4.2;
      const sc = Math.sin(cycle * Math.PI);
      r.scale.setScalar(Math.max(0.15, sc * 1.15));
    });
  };
}

function buildHammerProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x4338ca,
    metalness: 0.45,
    roughness: 0.28,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    metalness: 0.6,
    roughness: 0.25,
  });
  const bugMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x15803d,
    emissiveIntensity: 0.5,
    roughness: 0.35,
  });
  const waveMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(34, 72, 26);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 52, 10), handleMat);
  handle.position.y = 24;

  const head = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 28, 16), headMat);
  head.rotation.x = Math.PI / 2;
  head.position.y = 48;

  const capFront = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 3, 16), capMat);
  capFront.rotation.x = Math.PI / 2;
  capFront.position.set(0, 48, 14.5);

  const capBack = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 3, 16), capMat);
  capBack.rotation.x = Math.PI / 2;
  capBack.position.set(0, 48, -14.5);

  hammerPivot.add(handle, head, capFront, capBack);
  root.add(hammerPivot);

  // Con "bug" nhỏ nằm trước mặt vịt bị đập bẹp
  const bugGroup = new THREE.Group();
  bugGroup.position.set(16, 12, 54);
  const bugBody = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 10), bugMat);
  bugBody.scale.set(1.15, 0.78, 1.3);
  const antMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
  const antL = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 9, 6), antMat);
  antL.position.set(-4, 7, 7);
  antL.rotation.set(0.5, 0, 0.35);
  const antR = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 9, 6), antMat);
  antR.position.set(4, 7, 7);
  antR.rotation.set(0.5, 0, -0.35);
  bugGroup.add(bugBody, antL, antR);
  root.add(bugGroup);

  const impactWave = new THREE.Mesh(new THREE.RingGeometry(8, 14, 24), waveMat);
  impactWave.rotation.x = -Math.PI / 2;
  impactWave.position.set(16, 5, 54);
  root.add(impactWave);

  return (t, progress) => {
    // 2 nhịp vung búa đập mạnh tại progress ~0.34 và ~0.72
    let swing = -0.35;
    let squish = 1;
    let wavePhase = -1;

    if (progress < 0.24) {
      swing = -0.35 - (progress / 0.24) * 0.95;
    } else if (progress < 0.36) {
      const k = (progress - 0.24) / 0.12;
      swing = -1.3 + k * 2.55;
    } else if (progress < 0.56) {
      const k = (progress - 0.36) / 0.2;
      swing = 1.25 - k * 2.55;
      squish = 0.25 + k * 0.45;
      wavePhase = k;
    } else if (progress < 0.7) {
      const k = (progress - 0.56) / 0.14;
      swing = -1.3 + k * 2.65;
      squish = 0.7;
    } else {
      const k = (progress - 0.7) / 0.3;
      swing = 1.35 - k * 1.45;
      squish = 0.16;
      wavePhase = Math.min(1, k * 1.6);
    }

    hammerPivot.rotation.x = swing;
    hammerPivot.rotation.z = -0.18 + Math.sin(t * 8) * 0.04;
    bugGroup.scale.set(1 + (1 - squish) * 0.55, squish, 1 + (1 - squish) * 0.55);
    bugGroup.position.y = 5 + squish * 7;

    if (wavePhase >= 0 && wavePhase < 1) {
      waveMat.opacity = (1 - wavePhase) * 0.85;
      impactWave.scale.setScalar(1 + wavePhase * 2.8);
    } else {
      waveMat.opacity = 0;
    }
  };
}

function buildEnvelopeProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.48 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const sealMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

  const envGroup = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(34, 22, 3.6), paperMat);
  const borderTop = new THREE.Mesh(new THREE.BoxGeometry(35.2, 1.4, 4.1), trimMat);
  borderTop.position.y = 10.6;
  const borderBot = new THREE.Mesh(new THREE.BoxGeometry(35.2, 1.4, 4.1), trimMat);
  borderBot.position.y = -10.6;

  // Nắp phong bì hình tam giác
  const flap = new THREE.Mesh(new THREE.ConeGeometry(17.5, 13, 3), paperMat);
  flap.rotation.z = Math.PI;
  flap.scale.set(1.0, 0.85, 0.22);
  flap.position.set(0, 4.5, 2.2);

  // Dấu sáp đỏ
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 1.4, 14), sealMat);
  seal.rotation.x = Math.PI / 2;
  seal.position.set(0, -0.5, 2.7);

  envGroup.add(body, borderTop, borderBot, flap, seal);
  root.add(envGroup);

  const sparks: THREE.Mesh[] = [];
  const spGeo = new THREE.OctahedronGeometry(2.6, 0);
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(spGeo, sparkMat);
    root.add(sp);
    sparks.push(sp);
  }

  return (t, progress) => {
    const lift = progress > 0.45 ? Math.sin(((progress - 0.45) / 0.55) * Math.PI) * 38 : 0;
    envGroup.position.set(
      Math.sin(t * 7.5) * 6,
      78 + lift + Math.sin(t * 9) * 3.5,
      44 + (progress > 0.45 ? 8 : 0)
    );
    envGroup.rotation.y = progress > 0.45 ? (progress - 0.45) * Math.PI * 3.6 : Math.sin(t * 6) * 0.22;
    envGroup.rotation.z = Math.sin(t * 8) * 0.14;

    sparks.forEach((sp, i) => {
      const a = t * 4.5 + i * (Math.PI / 2);
      sp.position.set(
        envGroup.position.x + Math.cos(a) * 26,
        envGroup.position.y + Math.sin(a * 1.4) * 16,
        envGroup.position.z + Math.sin(a) * 14
      );
      sp.rotation.y = t * 5 + i;
    });
  };
}

function buildEaselProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.65 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });

  const easel = new THREE.Group();
  easel.position.set(24, 0, 50);
  easel.rotation.y = -0.32;

  const legGeo = new THREE.CylinderGeometry(1.6, 1.8, 92, 8);
  const legL = new THREE.Mesh(legGeo, woodMat);
  legL.position.set(-16, 44, 0);
  legL.rotation.z = -0.14;
  const legR = new THREE.Mesh(legGeo, woodMat);
  legR.position.set(16, 44, 0);
  legR.rotation.z = 0.14;
  const legB = new THREE.Mesh(legGeo, woodMat);
  legB.position.set(0, 44, -18);
  legB.rotation.x = -0.28;

  const ledge = new THREE.Mesh(new THREE.BoxGeometry(44, 3, 6), woodMat);
  ledge.position.set(0, 52, 4);

  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(42, 34, 2.2), frameMat);
  boardFrame.position.set(0, 71, 2);
  boardFrame.rotation.x = -0.12;

  const board = new THREE.Mesh(new THREE.BoxGeometry(38, 30, 2.6), canvasMat);
  board.position.set(0, 71, 2.4);
  board.rotation.x = -0.12;

  easel.add(legL, legR, legB, ledge, boardFrame, board);

  // 4 cột biểu đồ 3D mọc dần lên khi vịt quét cọ vẽ
  const barColors = [0x38bdf8, 0x34d399, 0xfbbf24, 0xf43f5e];
  const barHeights = [10, 16, 13, 22];
  const bars: Array<{ mesh: THREE.Mesh; maxH: number }> = [];
  for (let i = 0; i < 4; i++) {
    const bMat = new THREE.MeshStandardMaterial({
      color: barColors[i],
      emissive: barColors[i],
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1, 2.2), bMat);
    bMesh.position.set(-11.5 + i * 7.6, 59, 4.6);
    bMesh.rotation.x = -0.12;
    easel.add(bMesh);
    bars.push({ mesh: bMesh, maxH: barHeights[i] });
  }
  root.add(easel);

  // Cọ vẽ 3D quét ngang bảng
  const brush = new THREE.Group();
  const bStick = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.4, 24, 8),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4 })
  );
  const bTip = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 7, 10),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.4 })
  );
  bTip.position.y = 14.5;
  brush.add(bStick, bTip);
  brush.rotation.set(0.95, 0, -0.55);
  root.add(brush);

  return (t, progress) => {
    bars.forEach((b, idx) => {
      const start = idx * 0.16;
      const grow = THREE.MathUtils.clamp((progress - start) / 0.32, 0.08, 1);
      const h = b.maxH * grow;
      b.mesh.scale.y = h;
      b.mesh.position.y = 59 + h * 0.5;
    });

    const sweep = Math.sin(t * 8.5);
    const strokeY = Math.cos(t * 5.2);
    brush.position.set(16 + sweep * 14, 72 + strokeY * 8, 42);
    brush.rotation.z = -0.55 + sweep * 0.38;
  };
}

function buildMultiverseDucksProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const configs: Array<{
    variant: 'captain_america' | 'thor' | 'cyber' | 'king' | 'wizard';
    bodyColor: number;
    accentColor: number;
    pos: [number, number, number];
    portalColor: number;
    yaw: number;
    phaseOffset: number;
  }> = [
    {
      variant: 'captain_america',
      bodyColor: 0x1d4ed8,
      accentColor: 0xdc2626,
      pos: [-250, 75, 25],
      portalColor: 0x2563eb,
      yaw: 0.42,
      phaseOffset: 0.0,
    },
    {
      variant: 'thor',
      bodyColor: 0x334155,
      accentColor: 0xf59e0b,
      pos: [250, 75, 25],
      portalColor: 0x38bdf8,
      yaw: -0.42,
      phaseOffset: 0.9,
    },
    {
      variant: 'cyber',
      bodyColor: 0x0f172a,
      accentColor: 0x06b6d4,
      pos: [-185, 240, 10],
      portalColor: 0x06b6d4,
      yaw: 0.3,
      phaseOffset: 1.8,
    },
    {
      variant: 'king',
      bodyColor: 0xfacc15,
      accentColor: 0xf97316,
      pos: [185, 240, 10],
      portalColor: 0xf59e0b,
      yaw: -0.3,
      phaseOffset: 2.7,
    },
    {
      variant: 'wizard',
      bodyColor: 0x581c87,
      accentColor: 0xc084fc,
      pos: [0, 305, 0],
      portalColor: 0xa855f7,
      yaw: 0.0,
      phaseOffset: 3.6,
    },
  ];

  const entries = configs.map((cfg) => {
    const slot = new THREE.Group();
    slot.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    slot.rotation.y = cfg.yaw;

    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.portalColor,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const discMat = new THREE.MeshBasicMaterial({
      color: cfg.portalColor,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    const portalGroup = new THREE.Group();
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(86, 7.2, 12, 42), ringMat);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(66, 3.6, 8, 34), ringMat);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(80, 32), discMat);
    portalGroup.add(outerRing, innerRing, disc);
    portalGroup.position.set(0, 62, -46);
    slot.add(portalGroup);

    // Dùng chính tạo hình NVIDIA MicroDuck BDX thật, reset scale nội bộ để không bị nhân đôi appState.modelScale
    const cloneRoot = createCloneMicroDuckMesh(cfg.bodyColor, cfg.accentColor);
    cloneRoot.scale.setScalar(1.0);
    const cloneHead = cloneRoot.getObjectByName('head');
    const cloneTorso = cloneRoot.getObjectByName('torso');
    if (cloneHead && cloneTorso) {
      buildCostumeAttachmentsForClone(cfg.variant, cloneHead, cloneTorso);
    }

    const legL = cloneRoot.getObjectByName('legL') || null;
    const legR = cloneRoot.getObjectByName('legR') || null;

    const duckHolder = new THREE.Group();
    duckHolder.add(cloneRoot);
    slot.add(duckHolder);
    root.add(slot);

    return { cfg, slot, portalGroup, outerRing, innerRing, duckHolder, cloneHead, cloneTorso, legL, legR };
  });

  // Các tia sáng đa vũ trụ xoay quanh tâm
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const sparks: THREE.Mesh[] = [];
  const spGeo = new THREE.OctahedronGeometry(9.5, 0);
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Mesh(spGeo, sparkMat);
    root.add(sp);
    sparks.push(sp);
  }

  return (t, progress) => {
    const portalOpen = progress < 0.14 ? progress / 0.14 : progress > 0.86 ? (1 - progress) / 0.14 : 1;
    const clampedPortal = THREE.MathUtils.clamp(portalOpen, 0.02, 1);

    entries.forEach((e, idx) => {
      e.portalGroup.scale.setScalar(clampedPortal);
      e.outerRing.rotation.z = t * (3.2 + idx * 0.35);
      e.innerRing.rotation.z = -t * (4.4 + idx * 0.25);

      const popIn = THREE.MathUtils.clamp((progress - 0.06 - idx * 0.04) / 0.12, 0, 1);
      const popOut = progress > 0.82 ? THREE.MathUtils.clamp((1 - progress) / 0.18, 0, 1) : 1;
      const duckVis = popIn * popOut;

      const ph = t * 6.8 + e.cfg.phaseOffset;
      e.duckHolder.scale.setScalar(Math.max(0.01, duckVis * 0.95));
      e.duckHolder.position.set(
        Math.sin(ph * 0.65) * 14,
        Math.abs(Math.sin(ph)) * 22 - 12,
        -46 + duckVis * 84
      );
      e.duckHolder.rotation.y = Math.sin(ph * 0.75) * 0.36;
      e.duckHolder.rotation.z = Math.sin(ph) * 0.1;

      if (e.legL && e.legR) {
        const step = Math.sin(ph * 1.4) * 0.42;
        e.legL.rotation.x = step;
        e.legR.rotation.x = -step;
      }
      if (e.cloneHead) {
        e.cloneHead.rotation.y = Math.sin(ph * 0.9) * 0.28;
        e.cloneHead.rotation.z = -Math.sin(ph) * 0.1;
      }
    });

    sparks.forEach((sp, i) => {
      const a = t * 2.8 + i * ((Math.PI * 2) / 12);
      sp.position.set(Math.cos(a) * 320, 210 + Math.sin(t * 3.2 + i) * 140, Math.sin(a) * 110);
      sp.rotation.y = t * 6;
      sp.scale.setScalar(clampedPortal);
    });
  };
}

function createElementTileTexture(
  atomicNum: number,
  symbol: string,
  name: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 118, 118);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(atomicNum), 14, 30);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(symbol, 64, 82);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(name, 64, 110);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function buildElementSphereProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const centerY = 165;
  const sphereRadius = 395;
  const sphereGroup = new THREE.Group();
  sphereGroup.position.set(0, centerY, 0);
  root.add(sphereGroup);

  // 1. Lưới hình cầu địa trắc phát sáng cỡ đại bao quanh vịt phi hành gia
  const icoGeo = new THREE.IcosahedronGeometry(sphereRadius, 2);
  const wireGeo = new THREE.WireframeGeometry(icoGeo);
  icoGeo.dispose();
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
  });
  const wireSphere = new THREE.LineSegments(wireGeo, wireMat);
  sphereGroup.add(wireSphere);

  // 2. 3 quỹ đạo nguyên tử nghiêng + 3 electron phát sáng chạy quanh cầu
  const orbitRadius = sphereRadius + 14;
  const orbitConfigs = [
    { rx: 0.55, ry: 0.25, color: 0x38bdf8, speed: 3.1 },
    { rx: -0.65, ry: 1.05, color: 0xa855f7, speed: -2.6 },
    { rx: 1.15, ry: -0.45, color: 0x34d399, speed: 3.6 },
  ];
  const electrons: Array<{ pivot: THREE.Group; speed: number }> = [];
  for (const oc of orbitConfigs) {
    const oPivot = new THREE.Group();
    oPivot.rotation.set(oc.rx, oc.ry, 0);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(orbitRadius, 3.0, 8, 64),
      new THREE.MeshBasicMaterial({ color: oc.color, transparent: true, opacity: 0.58 })
    );
    oPivot.add(ring);
    const ePivot = new THREE.Group();
    const electron = new THREE.Mesh(
      new THREE.SphereGeometry(12.5, 12, 12),
      new THREE.MeshBasicMaterial({ color: oc.color })
    );
    electron.position.set(orbitRadius, 0, 0);
    ePivot.add(electron);
    oPivot.add(ePivot);
    sphereGroup.add(oPivot);
    electrons.push({ pivot: ePivot, speed: oc.speed });
  }

  // 3. 24 ô nguyên tố hóa học cỡ lớn phân bố đều trên mặt cầu Fibonacci + mạng liên kết cộng hóa trị
  const elements: Array<[number, string, string, string]> = [
    [1, 'H', 'Hydro', '#38bdf8'],
    [2, 'He', 'Heli', '#c084fc'],
    [3, 'Li', 'Liti', '#f87171'],
    [6, 'C', 'Cacbon', '#34d399'],
    [7, 'N', 'Nito', '#38bdf8'],
    [8, 'O', 'Oxy', '#60a5fa'],
    [9, 'F', 'Flo', '#4ade80'],
    [10, 'Ne', 'Neon', '#e879f9'],
    [11, 'Na', 'Natri', '#fb923c'],
    [12, 'Mg', 'Magie', '#facc15'],
    [13, 'Al', 'Nhom', '#94a3b8'],
    [14, 'Si', 'Silic', '#2dd4bf'],
    [15, 'P', 'Photpho', '#f472b6'],
    [16, 'S', 'Luu huynh', '#fde047'],
    [17, 'Cl', 'Clo', '#4ade80'],
    [18, 'Ar', 'Argon', '#a78bfa'],
    [19, 'K', 'Kali', '#fb7185'],
    [20, 'Ca', 'Canxi', '#fbbf24'],
    [22, 'Ti', 'Titan', '#94a3b8'],
    [26, 'Fe', 'Sat', '#fb7185'],
    [29, 'Cu', 'Dong', '#f97316'],
    [47, 'Ag', 'Bac', '#e2e8f0'],
    [79, 'Au', 'Vang', '#fbbf24'],
    [92, 'U', 'Urani', '#22c55e'],
  ];

  const tileGeo = new THREE.PlaneGeometry(76, 76);
  const n = elements.length;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const nodePositions: THREE.Vector3[] = [];
  elements.forEach(([num, sym, name, color], i) => {
    const y = 1 - (i / (n - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const px = Math.cos(theta) * radiusAtY * (sphereRadius - 10);
    const py = y * (sphereRadius - 22);
    const pz = Math.sin(theta) * radiusAtY * (sphereRadius - 10);
    nodePositions.push(new THREE.Vector3(px, py, pz));

    const tex = createElementTileTexture(num, sym, name, color);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
    });
    const tile = new THREE.Mesh(tileGeo, mat);
    tile.position.set(px, py, pz);
    tile.lookAt(px * 2, py * 2, pz * 2);
    sphereGroup.add(tile);
  });

  // Lưới liên kết hóa học phát sáng nối các nguyên tố lân cận trên mặt cầu
  const bondVerts: number[] = [];
  for (let i = 0; i < nodePositions.length; i++) {
    for (let j = i + 1; j < nodePositions.length; j++) {
      if (nodePositions[i].distanceTo(nodePositions[j]) < 245) {
        bondVerts.push(
          nodePositions[i].x,
          nodePositions[i].y,
          nodePositions[i].z,
          nodePositions[j].x,
          nodePositions[j].y,
          nodePositions[j].z
        );
      }
    }
  }
  const bondGeo = new THREE.BufferGeometry();
  bondGeo.setAttribute('position', new THREE.Float32BufferAttribute(bondVerts, 3));
  const bondMat = new THREE.LineBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.42,
  });
  sphereGroup.add(new THREE.LineSegments(bondGeo, bondMat));

  // Trường sao vũ trụ lấp lánh bên trong hình cầu
  const starGeo = new THREE.OctahedronGeometry(4.2, 0);
  const starColors = [0xfef08a, 0x7dd3fc, 0xf9a8d4, 0x6ee7b7];
  const stars: Array<{ mesh: THREE.Mesh; baseScale: number; phase: number }> = [];
  for (let i = 0; i < 44; i++) {
    const r = 130 + ((i * 53) % 230);
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 44);
    const th = i * goldenAngle * 3.1;
    const sMesh = new THREE.Mesh(
      starGeo,
      new THREE.MeshBasicMaterial({ color: starColors[i % starColors.length] })
    );
    sMesh.position.set(
      Math.sin(phi) * Math.cos(th) * r,
      Math.cos(phi) * r,
      Math.sin(phi) * Math.sin(th) * r
    );
    sphereGroup.add(sMesh);
    stars.push({ mesh: sMesh, baseScale: 0.65 + (i % 4) * 0.25, phase: i * 0.7 });
  }

  // 4. Bộ đồ Phi Hành Gia nâng cấp (Mũ kính + Tấm che nắng vàng + Đèn đội đầu + Balo NASA PLSS + Vòng ion)
  const astroGear = new THREE.Group();
  const helmetGlass = new THREE.Mesh(
    new THREE.SphereGeometry(33, 20, 18),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.3,
      roughness: 0.1,
      metalness: 0.22,
    })
  );
  helmetGlass.position.set(0, 122, 4);

  const goldVisorMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.75,
  });
  const visorArc = new THREE.Mesh(
    new THREE.SphereGeometry(31.2, 18, 12, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.22, Math.PI * 0.38),
    goldVisorMat
  );
  visorArc.rotation.y = -Math.PI / 2;
  visorArc.position.set(0, 122, 5.2);

  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const lampL = new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 8), lampMat);
  lampL.position.set(-24, 134, 18);
  const lampR = new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 8), lampMat);
  lampR.position.set(24, 134, 18);

  const collarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.62, roughness: 0.24 });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(23, 3.4, 10, 26), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 94, 3);

  const packMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.4, roughness: 0.3 });
  const plssBody = new THREE.Mesh(new THREE.BoxGeometry(30, 32, 14), packMat);
  plssBody.position.set(0, 78, -22);
  const ledCols = [0x34d399, 0x38bdf8, 0xfbbf24];
  ledCols.forEach((col, li) => {
    const led = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 2), new THREE.MeshBasicMaterial({ color: col }));
    led.position.set(-8 + li * 8, 86, -29.2);
    astroGear.add(led);
  });

  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
  const jetL = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.8, 26, 12), collarMat);
  jetL.position.set(-11, 70, -25);
  const jetR = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.8, 26, 12), collarMat);
  jetR.position.set(11, 70, -25);
  const flameL = new THREE.Mesh(new THREE.ConeGeometry(4.8, 22, 10), flameMat);
  flameL.rotation.x = Math.PI;
  flameL.position.set(-11, 46, -25);
  const flameR = new THREE.Mesh(new THREE.ConeGeometry(4.8, 22, 10), flameMat);
  flameR.rotation.x = Math.PI;
  flameR.position.set(11, 46, -25);

  const ionRings: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const ir = new THREE.Mesh(
      new THREE.TorusGeometry(6.5, 1.0, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.75 })
    );
    ir.rotation.x = Math.PI / 2;
    astroGear.add(ir);
    ionRings.push(ir);
  }

  astroGear.add(helmetGlass, visorArc, lampL, lampR, collar, plssBody, jetL, jetR, flameL, flameR);
  root.add(astroGear);

  return (t, progress) => {
    // Khớp tuyệt đối đường bao plateau của clip astro_element_sphere trong animationBinder.ts
    const e = Math.min(1, progress / 0.12, (1 - progress) / 0.12);
    sphereGroup.rotation.y = t * 0.38;
    sphereGroup.rotation.x = Math.sin(t * 0.32) * 0.24;
    electrons.forEach((el) => {
      el.pivot.rotation.z = t * el.speed;
    });
    stars.forEach((st) => {
      st.mesh.scale.setScalar(st.baseScale * (0.65 + 0.45 * Math.sin(t * 4.5 + st.phase)));
      st.mesh.rotation.y = t * 2.5;
    });

    const driftX = Math.sin(t * 1.05) * 145 * e;
    const driftY = (105 + Math.sin(t * 1.75) * 72) * e;
    astroGear.position.set(driftX, driftY, 0);
    astroGear.rotation.x = Math.sin(t * 1.2) * 0.16 * e;
    astroGear.rotation.z = -Math.cos(t * 1.05) * 0.24 * e;
    astroGear.rotation.y = (appState.facingAngle || 0) + Math.sin(t * 0.85) * 0.45 * e;

    const flicker = 0.78 + Math.sin(t * 32) * 0.3;
    flameL.scale.set(1, flicker, 1);
    flameR.scale.set(1, 0.78 + Math.cos(t * 30) * 0.3, 1);

    ionRings.forEach((ir, i) => {
      const ph = (t * 2.2 + i * 0.25) % 1;
      const sideX = i % 2 === 0 ? -11 : 11;
      ir.position.set(sideX, 52 - ph * 34, -25);
      ir.scale.setScalar(0.75 + ph * 1.15);
      (ir.material as THREE.MeshBasicMaterial).opacity = (1 - ph) * 0.72;
    });
  };
}

function createShieldStarTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 128;
    const cy = 128;
    const circle = (r: number, color: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    circle(126, '#dc2626');
    circle(100, '#f8fafc');
    circle(76, '#dc2626');
    circle(52, '#1d4ed8');
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 44 : 18;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** 23. Captain America Endgame: Quăng khiên Vibranium boomerang + Triệu hồi Mjolnir sấm sét */
function buildCaptainEndgameProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.85,
  });
  const redRimMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.3,
    metalness: 0.45,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.65,
  });
  const shieldTex = createShieldStarTexture();
  const shieldGroup = new THREE.Group();
  const discRim = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 3.8, 32), redRimMat);
  const discFront = new THREE.Mesh(
    new THREE.CircleGeometry(27.5, 32),
    new THREE.MeshStandardMaterial({ map: shieldTex, roughness: 0.22, metalness: 0.55 })
  );
  discFront.rotation.x = -Math.PI / 2;
  discFront.position.y = 2.0;
  const discBack = new THREE.Mesh(new THREE.CircleGeometry(27, 28), silverMat);
  discBack.rotation.x = Math.PI / 2;
  discBack.position.y = -2.0;
  shieldGroup.add(discRim, discFront, discBack);
  root.add(shieldGroup);

  // Vòng năng lượng theo vệt ném khiên
  const trailRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const tr = new THREE.Mesh(
      new THREE.TorusGeometry(22 - i * 4, 1.4, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    root.add(tr);
    trailRings.push(tr);
  }

  // Búa Mjolnir bay từ xa vào tay phải Captain America
  const mjolnir = new THREE.Group();
  const mHead = new THREE.Mesh(new THREE.BoxGeometry(22, 16, 32), silverMat);
  mHead.position.y = 18;
  const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 30, 10), leatherMat);
  mHandle.position.y = -4;
  const mPommel = new THREE.Mesh(new THREE.SphereGeometry(3.8, 10, 10), silverMat);
  mPommel.position.y = -19.5;
  mjolnir.add(mHead, mHandle, mPommel);

  const catchRing = new THREE.Mesh(
    new THREE.TorusGeometry(24, 1.8, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.0 })
  );
  catchRing.position.set(44, 118, 16);
  root.add(catchRing);

  const arcBolts: THREE.Line[] = [];
  for (let b = 0; b < 4; b++) {
    const pts = [
      new THREE.Vector3(0, 18, 0),
      new THREE.Vector3((b % 2 === 0 ? 1 : -1) * 18, 28, 6),
      new THREE.Vector3(0, 42, -5),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 })
    );
    mjolnir.add(line);
    arcBolts.push(line);
  }
  mjolnir.visible = false;
  root.add(mjolnir);

  return (t, p) => {
    // Pha 1 [0..0.52]: Ném khiên vòng cung boomerang sang phải rồi quay về
    if (p < 0.52) {
      const u = p / 0.52;
      const arc = Math.sin(u * Math.PI);
      shieldGroup.position.set(-28 + arc * 185, 86 + arc * 48, 18 + arc * 26);
      shieldGroup.rotation.set(0.32, t * 18, 0.2 * arc);
      trailRings.forEach((tr, idx) => {
        const lag = Math.max(0, u - (idx + 1) * 0.07);
        const lArc = Math.sin(lag * Math.PI);
        tr.visible = lag > 0.02;
        tr.position.set(-28 + lArc * 185, 86 + lArc * 48, 12 + lArc * 20);
        tr.rotation.set(Math.PI / 2 - 0.3, 0, t * 5 + idx);
        (tr.material as THREE.MeshBasicMaterial).opacity = (1 - idx * 0.22) * 0.58;
      });
    } else {
      shieldGroup.position.set(-38, 86 + Math.sin(t * 4) * 3, 18);
      shieldGroup.rotation.set(Math.PI / 2 - 0.2, -0.45, 0.15);
      trailRings.forEach((tr) => {
        tr.visible = false;
      });
    }

    // Pha 2 [0.40..1.0]: Mjolnir lao từ xa tới và lóe tia sét xanh trong tay Cap
    if (p >= 0.4) {
      mjolnir.visible = true;
      const mu = Math.min(1, (p - 0.4) / 0.16);
      const ease = 1 - Math.pow(1 - mu, 3);
      mjolnir.position.set(190 + (46 - 190) * ease, 140 + (116 - 140) * ease, 16);
      mjolnir.rotation.set(0.25, -0.35 + (1 - ease) * 4.5, -0.42 + Math.sin(t * 7) * 0.06);

      const caught = p >= 0.54;
      const ringMat = catchRing.material as THREE.MeshBasicMaterial;
      if (caught) {
        const burst = Math.min(1, (p - 0.54) / 0.25);
        catchRing.scale.setScalar(0.6 + burst * 2.2);
        ringMat.opacity = Math.max(0.15, (1 - burst) * 0.9);
      } else {
        ringMat.opacity = 0;
      }
      arcBolts.forEach((line, idx) => {
        line.visible = caught && Math.sin(t * 28 + idx * 1.9) > -0.2;
        line.rotation.y = t * 8 + idx;
      });
    } else {
      mjolnir.visible = false;
      (catchRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  };
}

/** 24. Thor Endgame: Vung rìu Stormbreaker bổ xuống tạo vụ nổ sấm sét khổng lồ */
function buildThorEndgameProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const uruMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.18,
    metalness: 0.9,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.7,
  });
  const grootWoodMat = new THREE.MeshStandardMaterial({
    color: 0x713f12,
    roughness: 0.8,
  });
  const glowRuneMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const stormbreaker = new THREE.Group();
  const handle1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 54, 10), grootWoodMat);
  handle1.position.y = 8;
  const handleTop = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.8, 22, 10), grootWoodMat);
  handleTop.position.set(1.5, 42, 0);
  handleTop.rotation.z = -0.14;
  // Lưỡi rìu Uru cong + búa đầu sau
  const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(22, 24, 6), uruMat);
  bladeBody.position.set(14, 34, 0);
  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(8, 30, 3), uruMat);
  bladeEdge.position.set(25, 34, 0);
  const hammerPoll = new THREE.Mesh(new THREE.BoxGeometry(14, 18, 15), darkMetalMat);
  hammerPoll.position.set(-10, 34, 0);
  const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 22, 7.2), glowRuneMat);
  runeStrip.position.set(4, 34, 0);
  stormbreaker.add(handle1, handleTop, bladeBody, bladeEdge, hammerPoll, runeStrip);
  root.add(stormbreaker);

  // Vòng sấm tụ khí quanh Stormbreaker
  const chargeRings: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const cr = new THREE.Mesh(
      new THREE.TorusGeometry(28 + i * 10, 1.6, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.75 })
    );
    root.add(cr);
    chargeRings.push(cr);
  }

  // Quả cầu nổ sét & sóng xung kích mặt đất khi bổ rìu
  const impactPoint = new THREE.Vector3(34, 24, 22);
  const flashSphere = new THREE.Mesh(
    new THREE.SphereGeometry(24, 18, 16),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0 })
  );
  flashSphere.position.copy(impactPoint);
  root.add(flashSphere);

  const shockwaves: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const sw = new THREE.Mesh(
      new THREE.TorusGeometry(24 + i * 14, 2.2, 8, 32),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0xe0f2fe,
        transparent: true,
        opacity: 0,
      })
    );
    sw.rotation.x = Math.PI / 2;
    sw.position.set(impactPoint.x, 8, impactPoint.z);
    root.add(sw);
    shockwaves.push(sw);
  }

  // 8 tia sét 3D tỏa ra từ điểm chạm đất
  const lightningBolts: THREE.Line[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const midR = 45 + (i % 2) * 18;
    const endR = 95 + (i % 3) * 22;
    const pts = [
      impactPoint.clone(),
      new THREE.Vector3(
        impactPoint.x + Math.cos(ang + 0.18) * midR,
        impactPoint.y + 42 + (i % 2) * 22,
        impactPoint.z + Math.sin(ang + 0.18) * midR
      ),
      new THREE.Vector3(
        impactPoint.x + Math.cos(ang) * (endR * 0.72),
        impactPoint.y + 18,
        impactPoint.z + Math.sin(ang) * (endR * 0.72)
      ),
      new THREE.Vector3(
        impactPoint.x + Math.cos(ang - 0.12) * endR,
        4,
        impactPoint.z + Math.sin(ang - 0.12) * endR
      ),
    ];
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: 0,
      })
    );
    root.add(line);
    lightningBolts.push(line);
  }

  return (t, p) => {
    if (p < 0.4) {
      // Pha tụ sét vung Stormbreaker lên đỉnh đầu
      const u = p / 0.4;
      stormbreaker.position.set(16, 118 + u * 85, 16);
      stormbreaker.rotation.set(0.15, -0.25, 0.35 + u * 0.85);
      chargeRings.forEach((cr, idx) => {
        cr.visible = true;
        cr.position.set(16, 150 + u * 75, 16);
        cr.rotation.set(t * 4 + idx, t * 3.5, idx);
        (cr.material as THREE.MeshBasicMaterial).opacity = 0.72 * Math.sin(u * Math.PI * 0.5);
      });
    } else if (p < 0.56) {
      // Pha chém thẳng xuống mặt đất
      const u = (p - 0.4) / 0.16;
      const slam = u * u;
      stormbreaker.position.set(16 + 22 * slam, 203 - 155 * slam, 16 + 8 * slam);
      stormbreaker.rotation.set(0.25, -0.15, 1.2 - 2.35 * slam);
      chargeRings.forEach((cr) => {
        cr.visible = false;
      });
    } else {
      // Cắm rìu xuống đất & giật nhẹ
      const shake = Math.sin(t * 42) * Math.max(0, 1 - (p - 0.56) / 0.25) * 3;
      stormbreaker.position.set(38 + shake, 48, 24);
      stormbreaker.rotation.set(0.22, -0.15, -1.15);
      chargeRings.forEach((cr) => {
        cr.visible = false;
      });
    }

    // Vụ nổ sấm sét tại p >= 0.54
    if (p >= 0.54) {
      const bu = (p - 0.54) / 0.46;
      const flashMat = flashSphere.material as THREE.MeshBasicMaterial;
      const flashPulse = bu < 0.35 ? bu / 0.35 : 1 - (bu - 0.35) / 0.65;
      flashSphere.scale.setScalar(0.8 + bu * 3.2);
      flashMat.opacity = Math.max(0, flashPulse * 0.78);

      shockwaves.forEach((sw, idx) => {
        const wavePh = Math.max(0, Math.min(1, bu * 1.4 - idx * 0.16));
        sw.scale.setScalar(0.5 + wavePh * 2.6);
        (sw.material as THREE.MeshBasicMaterial).opacity =
          wavePh > 0 && wavePh < 1 ? (1 - wavePh) * 0.85 : 0;
      });

      lightningBolts.forEach((line, idx) => {
        const flicker = Math.sin(t * 36 + idx * 1.7) > -0.35 ? 1 : 0.25;
        (line.material as THREE.LineBasicMaterial).opacity =
          Math.max(0, (1 - bu * 0.88) * 0.95 * flicker);
        line.rotation.y = Math.sin(t * 14 + idx) * 0.08;
      });
    } else {
      (flashSphere.material as THREE.MeshBasicMaterial).opacity = 0;
      shockwaves.forEach((sw) => {
        (sw.material as THREE.MeshBasicMaterial).opacity = 0;
      });
      lightningBolts.forEach((line) => {
        (line.material as THREE.LineBasicMaterial).opacity = 0;
      });
    }
  };
}

/** 25. Spider-Man: Đu mạng nhện trên không rồi đáp xuống ôm lưng ("Ôi lưng tôi!") */
function buildSpiderManWebProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const webMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.92,
  });
  const silkCyanMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.7,
  });

  // 2 dây tơ nhện chính gắn lên điểm neo cao trên màn hình
  const makeWebLine = (anchorX: number, anchorY: number, anchorZ: number) => {
    const geo = new THREE.CylinderGeometry(1.15, 1.65, 1, 8);
    const mesh = new THREE.Mesh(geo, webMat);
    root.add(mesh);
    const anchorDot = new THREE.Mesh(new THREE.SphereGeometry(4.5, 10, 10), silkCyanMat);
    anchorDot.position.set(anchorX, anchorY, anchorZ);
    root.add(anchorDot);
    return { mesh, anchorDot, anchor: new THREE.Vector3(anchorX, anchorY, anchorZ) };
  };

  const webL = makeWebLine(-115, 310, -8);
  const webR = makeWebLine(125, 320, -8);

  // Vòng tơ nhện bắn ra ở tay
  const webBurstRing = new THREE.Mesh(
    new THREE.TorusGeometry(16, 1.4, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })
  );
  root.add(webBurstRing);

  // Hiệu ứng "Đau lưng" sau khi hạ cánh (các tia sét đau + vòng nhức đỏ/vàng sau lưng)
  const painGroup = new THREE.Group();
  painGroup.position.set(0, 74, -26);
  const painRing = new THREE.Mesh(
    new THREE.TorusGeometry(20, 2.2, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0 })
  );
  painGroup.add(painRing);
  const painZigs: THREE.Line[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const pts = [
      new THREE.Vector3(Math.cos(ang) * 10, Math.sin(ang) * 10, 0),
      new THREE.Vector3(Math.cos(ang + 0.2) * 24, Math.sin(ang + 0.2) * 24, -4),
      new THREE.Vector3(Math.cos(ang) * 38, Math.sin(ang) * 38, -2),
    ];
    const zig = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? 0xfacc15 : 0xf97316,
        transparent: true,
        opacity: 0,
      })
    );
    painGroup.add(zig);
    painZigs.push(zig);
  }
  root.add(painGroup);

  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();
  const handPos = new THREE.Vector3();

  const updateStrand = (
    strand: ReturnType<typeof makeWebLine>,
    from: THREE.Vector3,
    visible: boolean,
    scaleFade: number
  ) => {
    strand.mesh.visible = visible;
    strand.anchorDot.visible = visible;
    if (!visible) return;
    dirVec.subVectors(strand.anchor, from);
    const len = Math.max(1, dirVec.length());
    strand.mesh.position.copy(from).addScaledVector(dirVec, 0.5);
    strand.mesh.scale.set(scaleFade, len, scaleFade);
    strand.mesh.quaternion.setFromUnitVectors(upVec, dirVec.normalize());
  };

  return (t, p) => {
    // Khớp quỹ đạo đu của clip hero_spiderman_web trong animationBinder
    if (p < 0.56) {
      const u = p / 0.56;
      const swingX = Math.sin(u * Math.PI * 2.2) * 68;
      const swingY = 110 + Math.sin(u * Math.PI) * 62;
      const useRight = Math.cos(u * Math.PI * 2.2) >= 0;
      const fade = Math.min(1, u / 0.12, (0.56 - p) / 0.08);
      handPos.set(swingX + (useRight ? 26 : -26), swingY, 10);
      updateStrand(webR, handPos, useRight, fade);
      updateStrand(webL, handPos, !useRight, fade);
      webBurstRing.visible = true;
      webBurstRing.position.copy(handPos);
      webBurstRing.scale.setScalar(0.6 + ((t * 3.5) % 1) * 1.1);
      (webBurstRing.material as THREE.MeshBasicMaterial).opacity = (1 - ((t * 3.5) % 1)) * 0.78 * fade;
      painGroup.visible = false;
    } else {
      webL.mesh.visible = false;
      webL.anchorDot.visible = false;
      webR.mesh.visible = false;
      webR.anchorDot.visible = false;
      webBurstRing.visible = false;

      // Pha ôm lưng nhức mỏi
      painGroup.visible = true;
      const pu = (p - 0.56) / 0.44;
      const throb = 0.85 + Math.abs(Math.sin(t * 11)) * 0.45;
      painGroup.scale.setScalar(throb);
      (painRing.material as THREE.MeshBasicMaterial).opacity = Math.sin(pu * Math.PI) * 0.85;
      painZigs.forEach((z, idx) => {
        const zVis = Math.sin(t * 22 + idx * 1.2) > -0.3;
        (z.material as THREE.LineBasicMaterial).opacity = zVis ? 0.92 : 0.25;
      });
    }
  };
}

/** 26. Iron Man Endgame: Bay phản lực Repulsor rồi quỳ búng tay Nano Gauntlet 6 Viên Đá Vô Cực */
function buildIronManSnapProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.88,
  });
  const flameGroup = new THREE.Group();
  const jetCones: THREE.Mesh[] = [];
  [-15, 15].forEach((sx) => {
    const jet = new THREE.Mesh(new THREE.ConeGeometry(7.5, 40, 12), thrusterMat);
    jet.rotation.x = Math.PI;
    jet.position.set(sx, -16, -6);
    flameGroup.add(jet);
    jetCones.push(jet);
  });
  const flightRings: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const fr = new THREE.Mesh(
      new THREE.TorusGeometry(15, 1.4, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    fr.rotation.x = Math.PI / 2;
    flameGroup.add(fr);
    flightRings.push(fr);
  }
  root.add(flameGroup);

  // Găng Tay Nano Mark 85 + 6 Viên Đá Vô Cực
  const gauntlet = new THREE.Group();
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.2,
    metalness: 0.82,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.16,
    metalness: 0.88,
  });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(16, 18, 9), crimsonMat);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(8, 7, 16, 14), crimsonMat);
  cuff.position.y = -15;
  const goldBand = new THREE.Mesh(new THREE.BoxGeometry(17.5, 4.5, 10), goldMat);
  goldBand.position.y = -6;
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(5, 12, 5), goldMat);
  thumb.position.set(-9.5, 6, 2);
  thumb.rotation.z = 0.45;
  const indexFinger = new THREE.Mesh(new THREE.BoxGeometry(4.5, 14, 5), goldMat);
  indexFinger.position.set(-2.5, 14, 1);
  gauntlet.add(palm, cuff, goldBand, thumb, indexFinger);

  const stoneColors = [0xfacc15, 0x3b82f6, 0xef4444, 0xa855f7, 0x22c55e, 0xf97316];
  const stonePositions: Array<[number, number, number]> = [
    [0, 1.5, 5.2],   // Mind (giữa)
    [-5, 7, 4.8],    // Space
    [0, 8, 4.8],     // Reality
    [5, 7, 4.8],     // Power
    [-6.5, 1.5, 4.5],// Time
    [6, 1.5, 4.5],   // Soul
  ];
  const stones: THREE.Mesh[] = [];
  stoneColors.forEach((col, i) => {
    const s = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.6, 0),
      new THREE.MeshBasicMaterial({ color: col })
    );
    s.position.set(...stonePositions[i]);
    gauntlet.add(s);
    stones.push(s);
  });
  gauntlet.visible = false;
  root.add(gauntlet);

  // Sóng búng tay vũ trụ (Snap cosmic shockwave + 6 tia đá vô cực)
  const snapCenter = new THREE.Vector3(44, 122, 22);
  const snapCore = new THREE.Mesh(
    new THREE.SphereGeometry(18, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0 })
  );
  snapCore.position.copy(snapCenter);
  root.add(snapCore);

  const cosmicRings: THREE.Mesh[] = [];
  [0xfef08a, 0x38bdf8, 0xf472b6].forEach((col, idx) => {
    const cr = new THREE.Mesh(
      new THREE.TorusGeometry(22 + idx * 8, 2.2, 10, 32),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0 })
    );
    cr.position.copy(snapCenter);
    cr.rotation.set(0.4 * idx, 0.5 * idx, 0);
    root.add(cr);
    cosmicRings.push(cr);
  });

  const stoneRays: THREE.Mesh[] = stoneColors.map((col, idx) => {
    const ray = new THREE.Mesh(
      new THREE.ConeGeometry(4.5, 85, 8),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0 })
    );
    ray.position.copy(snapCenter);
    const ang = (idx / 6) * Math.PI * 2;
    ray.rotation.set(Math.sin(ang) * 0.7, 0, Math.cos(ang) * 1.1);
    root.add(ray);
    return ray;
  });

  return (t, p) => {
    // Pha 1 [0..0.46]: Bay lượn với 2 luồng phản lực xanh
    if (p < 0.46) {
      const u = p / 0.46;
      const hoverX = Math.sin(u * Math.PI * 2) * 52;
      const hoverY = Math.sin(u * Math.PI) * 74;
      flameGroup.visible = true;
      flameGroup.position.set(hoverX, hoverY, 0);
      flameGroup.rotation.z = -Math.cos(u * Math.PI * 2) * 0.2;
      jetCones.forEach((jc, idx) => {
        jc.scale.set(1, 0.8 + Math.sin(t * 36 + idx) * 0.3, 1);
      });
      flightRings.forEach((fr, idx) => {
        const ph = (t * 3.4 + idx * 0.25) % 1;
        fr.position.set(idx % 2 === 0 ? -15 : 15, -18 - ph * 34, -6);
        fr.scale.setScalar(0.65 + ph * 1.2);
        (fr.material as THREE.MeshBasicMaterial).opacity = (1 - ph) * 0.72;
      });
    } else {
      flameGroup.visible = false;
    }

    // Pha 2 [0.44..1.0]: Quỳ giơ Găng Tay Nano 6 Đá Vô Cực -> Búng tay ở p = 0.72
    if (p >= 0.44) {
      gauntlet.visible = true;
      const gu = Math.min(1, (p - 0.44) / 0.22);
      const liftY = 76 + Math.sin(gu * Math.PI * 0.5) * 44;
      gauntlet.position.set(44, liftY, 22);
      gauntlet.rotation.set(-0.15, -0.35, -0.1 + Math.sin(t * 6) * 0.05);
      stones.forEach((st, idx) => {
        st.scale.setScalar(0.9 + Math.sin(t * 14 + idx) * 0.35);
      });
    } else {
      gauntlet.visible = false;
    }

    // Pha 3 [0.72..1.0]: Sóng xung kích búng tay vàng-trắng rực rỡ
    if (p >= 0.72) {
      const su = (p - 0.72) / 0.28;
      const flash = su < 0.28 ? su / 0.28 : 1 - (su - 0.28) / 0.72;
      snapCore.scale.setScalar(0.6 + su * 5.2);
      (snapCore.material as THREE.MeshBasicMaterial).opacity = Math.max(0, flash * 0.85);
      cosmicRings.forEach((cr, idx) => {
        const ru = Math.max(0, Math.min(1, su * 1.3 - idx * 0.14));
        cr.scale.setScalar(0.5 + ru * 3.6);
        cr.rotation.z += 0.08;
        (cr.material as THREE.MeshBasicMaterial).opacity = ru > 0 && ru < 1 ? (1 - ru) * 0.88 : 0;
      });
      stoneRays.forEach((ray, idx) => {
        ray.scale.set(1 + su * 0.8, 0.4 + su * 2.2, 1 + su * 0.8);
        (ray.material as THREE.MeshBasicMaterial).opacity = Math.max(0, flash * 0.78);
        ray.rotation.y = t * 4 + idx;
      });
    } else {
      (snapCore.material as THREE.MeshBasicMaterial).opacity = 0;
      cosmicRings.forEach((cr) => {
        (cr.material as THREE.MeshBasicMaterial).opacity = 0;
      });
      stoneRays.forEach((ray) => {
        (ray.material as THREE.MeshBasicMaterial).opacity = 0;
      });
    }
  };
}

/** 27. Ông Già Noel cưỡi Xe Vịt (Sleigh đỏ vàng + 2 Vịt Tuần Lộc kéo qua màn hình) */
function buildSantaDuckSleighProp(root: THREE.Group): ActiveActionProp['onUpdate'] {
  const sleighRedMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.32,
    metalness: 0.25,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.2,
    metalness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.65,
  });
  const rudolphMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const sleighAssembly = new THREE.Group();
  root.add(sleighAssembly);

  // Thân xe trượt tuyết đỏ-vàng (chứa Vịt Ông Già Noel ở giữa)
  const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 86), woodMat);
  floorDeck.position.set(0, 14, -4);
  const backRest = new THREE.Mesh(new THREE.BoxGeometry(56, 28, 8), sleighRedMat);
  backRest.position.set(0, 30, -44);
  backRest.rotation.x = -0.22;
  const frontDash = new THREE.Mesh(new THREE.BoxGeometry(54, 22, 8), sleighRedMat);
  frontDash.position.set(0, 26, 36);
  frontDash.rotation.x = 0.25;
  sleighAssembly.add(floorDeck, backRest, frontDash);

  [-28, 28].forEach((sx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(4, 20, 82), sleighRedMat);
    sideWall.position.set(sx, 24, -4);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4, 86), goldMat);
    topRail.position.set(sx, 34.5, -4);
    const runner = new THREE.Mesh(new THREE.BoxGeometry(4, 3.5, 108), goldMat);
    runner.position.set(sx, 3, 2);
    const curlTip = new THREE.Mesh(
      new THREE.TorusGeometry(11, 2.0, 8, 16, Math.PI * 0.85),
      goldMat
    );
    curlTip.rotation.y = Math.PI / 2;
    curlTip.position.set(sx, 14, 54);
    const strutF = new THREE.Mesh(new THREE.BoxGeometry(3, 12, 4), goldMat);
    strutF.position.set(sx, 9, 28);
    const strutB = new THREE.Mesh(new THREE.BoxGeometry(3, 12, 4), goldMat);
    strutB.position.set(sx, 9, -32);
    sleighAssembly.add(sideWall, topRail, runner, curlTip, strutF, strutB);
  });

  // Đống hộp quà chất phía sau xe
  const giftSpecs: Array<[number, number, number, number, number]> = [
    [-12, 24, -29, 14, 0x22c55e],
    [12, 24, -27, 13, 0x38bdf8],
    [0, 36, -32, 12, 0xfacc15],
    [-6, 25, -16, 10, 0xf43f5e],
  ];
  for (const [gx, gy, gz, gSize, gCol] of giftSpecs) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(gSize, gSize, gSize),
      new THREE.MeshStandardMaterial({ color: gCol, roughness: 0.35 })
    );
    box.position.set(gx, gy, gz);
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(gSize + 0.8, 2.2, gSize + 0.8),
      goldMat
    );
    ribbon.position.set(gx, gy, gz);
    sleighAssembly.add(box, ribbon);
  }

  // 2 Vịt Tuần Lộc kéo xe phía trước (+Z)
  const reindeerDucks: THREE.Group[] = [];
  [-24, 24].forEach((rx, idx) => {
    const rd = createCloneMicroDuckMesh(0xb45309, 0xf97316);
    rd.scale.setScalar(0.5);
    rd.position.set(rx, 4, 88);

    // Gắn sừng tuần lộc vàng & mũi đỏ Rudolph
    const antlerGroup = new THREE.Group();
    antlerGroup.position.set(0, 128, 4);
    [-1, 1].forEach((side) => {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 28, 8), goldMat);
      stem.position.set(side * 15, 14, 0);
      stem.rotation.z = -side * 0.36;
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 14, 8), goldMat);
      fork.position.set(side * 22, 18, 4);
      fork.rotation.z = side * 0.45;
      antlerGroup.add(stem, fork);
    });
    if (idx === 0) {
      const nose = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 12), rudolphMat);
      nose.position.set(0, -18, 34);
      antlerGroup.add(nose);
    }
    rd.add(antlerGroup);
    sleighAssembly.add(rd);
    reindeerDucks.push(rd);

    // Dây cương vàng nối từ xe tới vịt tuần lộc
    const rein = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 58, 6), goldMat);
    rein.rotation.x = Math.PI / 2;
    rein.position.set(rx * 0.72, 28, 60);
    sleighAssembly.add(rein);
  });

  // Tuyết sao vàng lấp lánh quanh đoàn xe
  const magicSparkles: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Mesh(
      new THREE.OctahedronGeometry(3.0, 0),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfef08a : 0xbae6fd,
        transparent: true,
        opacity: 0.85,
      })
    );
    sleighAssembly.add(sp);
    magicSparkles.push(sp);
  }

  return (t, _p) => {
    const dir = appState.walkDir >= 0 ? 1 : -1;
    sleighAssembly.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    sleighAssembly.rotation.x = Math.sin(t * 4.5) * 0.06;

    reindeerDucks.forEach((rd, idx) => {
      const ph = t * 9.5 + idx * 1.4;
      rd.position.y = 6 + Math.max(0, Math.sin(ph)) * 14;
      rd.rotation.x = Math.cos(ph) * 0.16;
    });

    magicSparkles.forEach((sp, i) => {
      const u = (t * 0.9 + i / magicSparkles.length) % 1;
      sp.position.set(
        Math.sin(i * 2.1 + t * 3) * 38,
        14 + Math.cos(i * 1.7 + t * 2.4) * 26,
        92 - u * 155
      );
      sp.rotation.y = t * 5 + i;
      (sp.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.85;
    });
  };
}

function createPropUpdater(id: ActionProp3DId, root: THREE.Group): ActiveActionProp['onUpdate'] {
  switch (id) {
    case 'prop_books':
      return buildBooksProp(root);
    case 'prop_pipe':
      return buildPipeProp(root);
    case 'prop_question':
      return buildQuestionProp(root);
    case 'prop_exclamation':
      return buildExclamationProp(root);
    case 'prop_lightbulb':
      return buildLightbulbProp(root);
    case 'prop_coffee':
      return buildCoffeeProp(root);
    case 'prop_zzz':
      return buildZzzProp(root);
    case 'prop_magnifier':
      return buildMagnifierProp(root);
    case 'prop_music':
      return buildMusicProp(root);
    case 'prop_trophy':
      return buildTrophyProp(root);
    case 'prop_hearts':
      return buildHeartsProp(root);
    case 'prop_hologram':
      return buildHologramProp(root);
    case 'prop_dumbbell':
      return buildDumbbellProp(root);
    case 'prop_camera_flash':
      return buildCameraFlashProp(root);
    case 'prop_crown_aura':
      return buildCrownAuraProp(root);
    case 'prop_lightning_aura':
      return buildLightningAuraProp(root);
    case 'prop_magic_circle':
      return buildMagicCircleProp(root);
    case 'prop_hammer':
      return buildHammerProp(root);
    case 'prop_envelope':
      return buildEnvelopeProp(root);
    case 'prop_easel':
      return buildEaselProp(root);
    case 'prop_multiverse_ducks':
      return buildMultiverseDucksProp(root);
    case 'prop_element_sphere':
      return buildElementSphereProp(root);
    case 'prop_captain_endgame':
      return buildCaptainEndgameProp(root);
    case 'prop_thor_endgame':
      return buildThorEndgameProp(root);
    case 'prop_spiderman_web':
      return buildSpiderManWebProp(root);
    case 'prop_ironman_snap':
      return buildIronManSnapProp(root);
    case 'prop_santa_duck_sleigh':
      return buildSantaDuckSleighProp(root);
  }
}

function removePropAt(index: number) {
  const item = activeProps[index];
  if (!item) return;
  scene.remove(item.root);
  disposeObjectTree(item.root);
  activeProps.splice(index, 1);
}

export function spawnActionProp3D(id: ActionProp3DId, durationSec = 3.2) {
  const duration = THREE.MathUtils.clamp(durationSec || 3.2, 0.8, 24);
  const existing = activeProps.find((p) => p.id === id);
  if (existing) {
    existing.life = 0;
    existing.duration = duration;
    return;
  }

  while (activeProps.length >= MAX_ACTIVE_PROPS) {
    removePropAt(0);
  }

  const root = new THREE.Group();
  const s = appState.modelScale || 1.0;
  root.scale.setScalar(s);
  root.position.set(appState.posX, -appState.posY, (appState.posZ || 0) + 12 * s);
  const followFacing =
    id === 'prop_pipe' ||
    id === 'prop_magnifier' ||
    id === 'prop_hologram' ||
    id === 'prop_dumbbell' ||
    id === 'prop_hammer' ||
    id === 'prop_envelope' ||
    id === 'prop_easel';
  if (followFacing) {
    root.rotation.y = appState.facingAngle || 0;
  }

  const onUpdate = createPropUpdater(id, root);
  onUpdate(0, 0);
  scene.add(root);

  activeProps.push({
    id,
    root,
    life: 0,
    duration,
    followFacing,
    onUpdate,
  });
}

export function stopAllActionProps3D() {
  while (activeProps.length > 0) {
    removePropAt(activeProps.length - 1);
  }
}

export function hasActiveActionProps3D(): boolean {
  return activeProps.length > 0;
}

export function updateActionProps3D(delta: number, _elapsed: number) {
  if (activeProps.length === 0) return;
  const s = appState.modelScale || 1.0;

  for (let i = activeProps.length - 1; i >= 0; i--) {
    const p = activeProps[i];
    p.life += delta;
    if (p.life >= p.duration) {
      removePropAt(i);
      continue;
    }
    const progress = p.life / p.duration;
    const fadeIn = p.life < 0.18 ? p.life / 0.18 : 1;
    const fadeOut = p.duration - p.life < 0.24 ? (p.duration - p.life) / 0.24 : 1;
    const env = Math.max(0.05, Math.min(1, fadeIn, fadeOut));

    p.root.position.set(appState.posX, -appState.posY, (appState.posZ || 0) + 12 * s);
    p.root.scale.setScalar(s * (0.4 + 0.6 * env));
    if (p.followFacing) {
      p.root.rotation.y = appState.facingAngle || 0;
    }
    p.onUpdate(p.life, progress);
  }
}
