import * as THREE from 'three';
import * as maplibregl from 'maplibre-gl';
import { appState } from '../../../core/state';
import { getMapRigSource } from '../../../characters/microduck/microduckRealModel';
import { getOrionMapRigSource } from '../../../characters/orion/orionRealModel';
import { getJumperMapRigSource } from '../../../characters/jumper/jumperRealModel';
import { createCloneMicroDuckMesh } from '../../../characters/microduck/microduckModel';
import { getMapDuckLayerSnapshot, type MapWindowKind } from './mapDuckBridge';

export interface Duck3dCustomLayer extends maplibregl.CustomLayerInterface {
  id: string;
  type: 'custom';
  renderingMode: '3d';
}

function disposeGroupResources(root: THREE.Object3D) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) geos.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => mats.add(m));
      } else if (obj.material) {
        mats.add(obj.material);
      }
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/**
 * Tạo MapLibre WebGL CustomLayer render trực tiếp MicroDuck 3D thật vào không gian bản đồ 2D/3D,
 * chia sẻ Depth Buffer với các tòa nhà 3D để Vịt có thể đi khuất sau tòa nhà và đổ bóng xuống mặt đường.
 */
export function createDuck3dMapLayer(
  ownerKind: MapWindowKind,
  layerId = `duck-3d-world-avatar-${ownerKind}`
): Duck3dCustomLayer {
  let mapInstance: maplibregl.Map | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.Camera | null = null;

  let originGroup: THREE.Group | null = null;
  let checkpointGroup: THREE.Group | null = null;
  let cpActiveRing: THREE.Mesh | null = null;
  let cpActiveBeacon: THREE.Mesh | null = null;
  let cpPreviewGroup: THREE.Group | null = null;
  let guidanceArrowPivot: THREE.Group | null = null;
  let shockwaveRingMesh: THREE.Mesh | null = null;
  const arcadeStarMeshes: THREE.Group[] = [];
  const arcadePowerupMeshes: THREE.Group[] = [];
  const arcadeDroneMeshes: THREE.Group[] = [];
  let groundShadowGroup: THREE.Group | null = null;
  let ringMesh: THREE.Mesh | null = null;
  let duckHeadingRoot: THREE.Group | null = null;
  let duckVisualPivot: THREE.Group | null = null;
  let duckModel: THREE.Group | null = null;
  let jetpackGroup: THREE.Group | null = null;
  let flameCones: THREE.Mesh[] = [];
  let sleighGroup: THREE.Group | null = null;
  let legLNode: THREE.Object3D | null = null;
  let legRNode: THREE.Object3D | null = null;
  let duckHeightUnits = 120;
  let builtColorSignature = '';
  let lastFrameMs = performance.now();
  let stridePhase = 0;

  let rigPairs: [THREE.Mesh, THREE.Mesh][] = [];
  let isUsingRealOnnxRig = false;
  const syncRig = () => {
    for (const [source, copy] of rigPairs) {
      copy.position.copy(source.position);
      copy.quaternion.copy(source.quaternion);
      copy.scale.copy(source.scale);
      copy.visible = source.visible;
      // Sync live skin/LED colors from active real MicroDuck
      if (
        !Array.isArray(source.material) &&
        !Array.isArray(copy.material) &&
        'color' in source.material &&
        'color' in copy.material
      ) {
        (copy.material as THREE.MeshStandardMaterial).color.copy(
          (source.material as THREE.MeshStandardMaterial).color
        );
      }
      copy.updateMatrix();
    }
  };
  const rebuildDuckMesh = () => {
    if (!duckVisualPivot) return;
    const bodyCol = appState.duckBodyColor || '#f4f4f6';
    const accentCol = appState.duckAccentColor || '#f97316';
    const rig =
      appState.builtinModelType === 'orion'
        ? getOrionMapRigSource()
        : appState.builtinModelType === 'jumper'
          ? getJumperMapRigSource()
          : appState.builtinModelType === 'microduck'
            ? (() => {
                const m = getMapRigSource();
                return m ? { ...m, yawOffsetRad: 0 } : null;
              })()
            : null;
    const sig =
      appState.builtinModelType +
      '_' +
      bodyCol +
      '_' +
      accentCol +
      '_' +
      (rig?.id || 'classic') +
      '_' +
      (rig ? rig.entries.length : 0);
    if (builtColorSignature === sig && duckModel) {
      if (isUsingRealOnnxRig) syncRig();
      return;
    }
    builtColorSignature = sig;

    if (duckModel) {
      duckVisualPivot.remove(duckModel);
      disposeGroupResources(duckModel);
      duckModel = null;
    }

    rigPairs = [];
    isUsingRealOnnxRig = Boolean(rig);
    const mesh = rig ? new THREE.Group() : createCloneMicroDuckMesh(bodyCol, accentCol);
    if (rig) {
      for (const { mesh: source } of rig.entries) {
        const copy = source.clone(true);
        copy.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry = o.geometry.clone();
        });
        rigPairs.push([source, copy]);
        mesh.add(copy);
      }
      mesh.rotation.y = rig.yawOffsetRad || 0;
      syncRig();
    }
    mesh.scale.setScalar(1);
    mesh.position.set(0, 0, 0);
    // Đảm bảo DoubleSide để ma trận Mercator Y-flip không bao giờ làm khuất mặt lưới
    mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => {
            const c = m.clone();
            c.side = THREE.DoubleSide;
            return c;
          });
        } else {
          const c = obj.material.clone();
          c.side = THREE.DoubleSide;
          obj.material = c;
        }
      }
    });
    mesh.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(mesh);
    const sizeY = box.max.y - box.min.y;
    duckHeightUnits = Number.isFinite(sizeY) && sizeY > 5 ? sizeY : 155;
    // Với MicroDuck ONNX thật, mặt đất MuJoCo đã ở y = 0 (không dịch chuyển để bước chân bám sát mặt đường)
    if (!isUsingRealOnnxRig && Number.isFinite(box.min.y)) {
      mesh.position.y = -box.min.y;
    } else {
      mesh.position.y = 0;
    }

    legLNode = isUsingRealOnnxRig ? null : (mesh.getObjectByName('legL') ?? null);
    legRNode = isUsingRealOnnxRig ? null : (mesh.getObjectByName('legR') ?? null);
    duckModel = mesh;
    duckVisualPivot.add(mesh);
  };

  return {
    id: layerId,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: maplibregl.Map, gl: WebGL2RenderingContext) {
      mapInstance = map;
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.35);
      scene.add(hemi);

      const dirSun = new THREE.DirectionalLight(0xffffff, 1.6);
      dirSun.position.set(40, -60, 120);
      scene.add(dirSun);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
      rimLight.position.set(-50, 50, 45);
      scene.add(rimLight);

      originGroup = new THREE.Group();
      scene.add(originGroup);

      // Cổng Checkpoint 3D phát sáng cho chế độ Đua Phố (render trực tiếp trong không gian 3D bản đồ)
      checkpointGroup = new THREE.Group();
      checkpointGroup.visible = false;
      const pillarMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      for (const ox of [-9.5, 9.5]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 18, 12), pillarMat);
        pillar.rotation.x = Math.PI / 2;
        pillar.position.set(ox, 0, 9);
        checkpointGroup.add(pillar);
      }
      cpActiveRing = new THREE.Mesh(
        new THREE.TorusGeometry(9.5, 0.85, 10, 32),
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        })
      );
      cpActiveRing.position.set(0, 0, 10.5);
      checkpointGroup.add(cpActiveRing);

      cpActiveBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 4.8, 72, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      cpActiveBeacon.rotation.x = Math.PI / 2;
      cpActiveBeacon.position.set(0, 0, 36);
      checkpointGroup.add(cpActiveBeacon);
      originGroup.add(checkpointGroup);

      cpPreviewGroup = new THREE.Group();
      cpPreviewGroup.visible = false;
      const previewRing = new THREE.Mesh(
        new THREE.TorusGeometry(8.5, 0.55, 8, 28),
        new THREE.MeshBasicMaterial({
          color: 0xa78bfa,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      );
      previewRing.position.set(0, 0, 8);
      cpPreviewGroup.add(previewRing);
      originGroup.add(cpPreviewGroup);

      // Mũi tên Radar 3D xoay quanh chân Vịt chỉ thẳng về mục tiêu gần nhất (Sao / Cổng Checkpoint)
      guidanceArrowPivot = new THREE.Group();
      guidanceArrowPivot.visible = false;
      guidanceArrowPivot.position.z = 0.35;
      const guideCone = new THREE.Mesh(
        new THREE.ConeGeometry(2.0, 5.2, 4),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      guideCone.rotation.z = Math.PI;
      guideCone.position.set(0, -10.5, 0);
      guidanceArrowPivot.add(guideCone);
      originGroup.add(guidanceArrowPivot);

      // Sóng Xung Kích 3D mở rộng khi bấm phím Q
      shockwaveRingMesh = new THREE.Mesh(
        new THREE.RingGeometry(4.5, 6.2, 36),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      shockwaveRingMesh.visible = false;
      shockwaveRingMesh.position.z = 1.6;
      originGroup.add(shockwaveRingMesh);

      // Pool 10 Ngôi sao 3D vàng phát sáng (Arcade Treasure / Escape)
      const starGemGeo = new THREE.OctahedronGeometry(3.4, 0);
      const starGemMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.65,
        metalness: 0.4,
        roughness: 0.2,
        side: THREE.DoubleSide,
      });
      const starRingGeo = new THREE.RingGeometry(3.6, 4.6, 20);
      const starRingMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (let i = 0; i < 10; i++) {
        const g = new THREE.Group();
        g.visible = false;
        const gem = new THREE.Mesh(starGemGeo, starGemMat);
        gem.position.z = 4.8;
        const ring = new THREE.Mesh(starRingGeo, starRingMat);
        ring.position.z = 0.2;
        g.add(gem, ring);
        originGroup.add(g);
        arcadeStarMeshes.push(g);
      }

      // Pool 3 Hộp Năng Lượng Power-up 3D (Nam Châm / Turbo / Thời gian)
      const pwGeo = new THREE.IcosahedronGeometry(3.8, 0);
      for (let i = 0; i < 3; i++) {
        const g = new THREE.Group();
        g.visible = false;
        const mat = new THREE.MeshStandardMaterial({
          color: 0xa855f7,
          emissive: 0x7c3aed,
          emissiveIntensity: 0.7,
          roughness: 0.25,
          side: THREE.DoubleSide,
        });
        const orb = new THREE.Mesh(pwGeo, mat);
        orb.name = 'orb';
        orb.position.z = 5.4;
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(4.2, 5.4, 24),
          new THREE.MeshBasicMaterial({
            color: 0xe9d5ff,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        halo.position.z = 0.25;
        g.add(orb, halo);
        originGroup.add(g);
        arcadePowerupMeshes.push(g);
      }

      // Pool 3 Drone Tuần Tra Đỏ 3D (Chế độ Trốn Drone)
      for (let i = 0; i < 3; i++) {
        const g = new THREE.Group();
        g.visible = false;
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(3.2, 2.4, 2.2, 12),
          new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            metalness: 0.7,
            roughness: 0.25,
            side: THREE.DoubleSide,
          })
        );
        body.rotation.x = Math.PI / 2;
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(1.5, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        eye.name = 'eye';
        eye.position.set(0, -2.5, 0);
        const rotor = new THREE.Mesh(
          new THREE.TorusGeometry(4.4, 0.35, 6, 20),
          new THREE.MeshBasicMaterial({
            color: 0xf87171,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
          })
        );
        rotor.name = 'rotor';
        rotor.position.z = 1.2;
        const spot = new THREE.Mesh(
          new THREE.ConeGeometry(5.5, 9, 16, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xef4444,
            transparent: true,
            opacity: 0.22,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        spot.rotation.x = -Math.PI / 2;
        spot.position.z = -4.8;
        g.add(body, eye, rotor, spot);
        originGroup.add(g);
        arcadeDroneMeshes.push(g);
      }

      // Bóng tiếp đất + vòng định hướng công nghệ dưới chân Vịt (nằm sát mặt đường z = 0.08m)
      groundShadowGroup = new THREE.Group();
      groundShadowGroup.position.z = 0.08;

      const shadowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(4.4, 24),
        new THREE.MeshBasicMaterial({
          color: 0x020617,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
        })
      );
      groundShadowGroup.add(shadowDisc);

      ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(4.7, 5.6, 28),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      // Mũi tên hướng đi trên mặt đất (-Y_map = Bắc)
      const dirTip = new THREE.Mesh(
        new THREE.ConeGeometry(1.5, 3.2, 4),
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      dirTip.rotation.z = Math.PI;
      dirTip.position.set(0, -6.8, 0.05);
      ringMesh.add(dirTip);
      groundShadowGroup.add(ringMesh);
      originGroup.add(groundShadowGroup);

      // Khung xoay theo hướng đi + nâng từ trục +Z MapLibre
      duckHeadingRoot = new THREE.Group();
      duckVisualPivot = new THREE.Group();
      // Xoay +PI/2 quanh trục X đưa Y_three(lên) -> +Z_map(lên), +Z_three(mỏ) -> -Y_map(hướng Bắc)
      duckVisualPivot.rotation.x = Math.PI / 2;

      // Phụ kiện Jetpack 3D (Iron Man Flight)
      jetpackGroup = new THREE.Group();
      jetpackGroup.visible = false;
      const tankMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        metalness: 0.65,
        roughness: 0.25,
        side: THREE.DoubleSide,
      });
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      });
      flameCones = [];
      for (const ox of [-14, 14]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 30, 12), tankMat);
        tank.position.set(ox, 54, -22);
        jetpackGroup.add(tank);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(6.5, 26, 10), flameMat);
        flame.rotation.x = Math.PI;
        flame.position.set(ox, 28, -22);
        flameCones.push(flame);
        jetpackGroup.add(flame);
      }
      duckVisualPivot.add(jetpackGroup);

      // Phụ kiện Xe Trượt Đỏ Vàng (Santa Sleigh)
      sleighGroup = new THREE.Group();
      sleighGroup.visible = false;
      const runnerMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        metalness: 0.6,
        roughness: 0.3,
        side: THREE.DoubleSide,
      });
      const bodySleighMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.4,
        side: THREE.DoubleSide,
      });
      for (const ox of [-24, 24]) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(4.5, 5, 76), runnerMat);
        runner.position.set(ox, 2.5, 0);
        sleighGroup.add(runner);
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(52, 8, 62), bodySleighMat);
      deck.position.set(0, 8, -2);
      sleighGroup.add(deck);
      duckVisualPivot.add(sleighGroup);

      duckHeadingRoot.add(duckVisualPivot);
      originGroup.add(duckHeadingRoot);

      rebuildDuckMesh();

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
    },

    render(_gl: WebGL2RenderingContext, options) {
      const snap = getMapDuckLayerSnapshot();
      if (!snap || !snap.active || snap.windowId !== ownerKind || ownerKind === 'globe' || ownerKind === 'fpv') {
        return;
      }
      if (!renderer || !scene || !camera || !originGroup || !duckHeadingRoot || !duckVisualPivot) {
        return;
      }

      rebuildDuckMesh();

      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      // Tính kích thước thật (~9.5m tại zoom mặc định để đi lọt gọn các con phố giữa tòa nhà 3D)
      const targetHeightMeters = 9.5 * snap.scaleFactor;
      const modelToMeters = targetHeightMeters / Math.max(10, duckHeightUnits);

      const coord = maplibregl.MercatorCoordinate.fromLngLat([snap.lng, snap.lat], 0);
      const meterUnit = coord.meterInMercatorCoordinateUnits();

      // Ma trận chuẩn đưa 1 đơn vị Three.js trong originGroup thành đúng 1 mét thực tại (lng, lat)
      const worldMatrix = new THREE.Matrix4()
        .makeTranslation(coord.x, coord.y, 0)
        .scale(new THREE.Vector3(meterUnit, meterUnit, meterUnit));

      const mapMatrix = new THREE.Matrix4().fromArray(
        options.defaultProjectionData.mainMatrix as ArrayLike<number>
      );
      camera.projectionMatrix = mapMatrix.multiply(worldMatrix);

      // Cập nhật vị trí & diễn hoạt dáng đi/bay 3D
      duckHeadingRoot.position.z = Math.max(0, snap.altitudeM);
      duckHeadingRoot.rotation.z = (snap.headingDeg * Math.PI) / 180;
      duckVisualPivot.scale.setScalar(modelToMeters);

      const absSpeed = Math.abs(snap.speedMps);
      const isMoving = absSpeed > 0.5;
      const isFly = snap.travelStyle === 'ironman' || snap.travelStyle === 'santa';

      if (isUsingRealOnnxRig) {
        // Khi dùng MicroDuck ONNX thật: MuJoCo đã diễn hoạt đôi chân & trọng tâm thật 100%, không cộng hop giả!
        if (isFly && isMoving) {
          stridePhase += dt * 6.5;
          duckHeadingRoot.position.z += Math.sin(stridePhase) * 0.45;
        }
        const flyLean = isFly && isMoving ? 0.18 : 0;
        const flyBank = isFly
          ? THREE.MathUtils.clamp(-snap.steerInput * 0.3, -0.35, 0.35)
          : 0;
        duckVisualPivot.rotation.x = Math.PI / 2 + flyLean;
        duckVisualPivot.rotation.z = flyBank;
      } else {
        if (isMoving) {
          stridePhase += dt * (isFly ? 7 : 12.5);
          const hopOffset = isFly
            ? Math.sin(stridePhase) * 0.55
            : Math.abs(Math.sin(stridePhase)) * 0.7;
          duckHeadingRoot.position.z += hopOffset;
          if (legLNode && legRNode) {
            const swing = isFly ? 0.32 : Math.sin(stridePhase) * 0.58;
            legLNode.rotation.x = swing;
            legRNode.rotation.x = isFly ? 0.32 : -swing;
          }
        } else {
          stridePhase += dt * 2.4;
          if (legLNode && legRNode) {
            legLNode.rotation.x *= 0.85;
            legRNode.rotation.x *= 0.85;
          }
        }

        const leanForward = isMoving ? (isFly ? 0.24 : 0.11) : 0;
        const bankAngle = THREE.MathUtils.clamp(
          -snap.steerInput * (isFly ? 0.35 : 0.18),
          -0.4,
          0.4
        );
        duckVisualPivot.rotation.x = Math.PI / 2 + leanForward;
        duckVisualPivot.rotation.z = bankAngle;
      }

      if (jetpackGroup) {
        jetpackGroup.visible = snap.travelStyle === 'ironman';
        if (jetpackGroup.visible) {
          const flamePulse = 0.8 + Math.sin(nowMs * 0.03) * 0.35 + (isMoving ? 0.4 : 0);
          flameCones.forEach((f) => f.scale.set(1, flamePulse, 1));
        }
      }
      if (sleighGroup) {
        sleighGroup.visible = snap.travelStyle === 'santa';
      }

      if (groundShadowGroup && ringMesh) {
        const shadowShrink = Math.max(0.38, 1 - snap.altitudeM * 0.012);
        groundShadowGroup.scale.setScalar(shadowShrink * snap.scaleFactor * 0.76);
        ringMesh.rotation.z = (snap.headingDeg * Math.PI) / 180;
        const pulse = 1 + Math.sin(nowMs * (snap.wallBlocked ? 0.02 : 0.005)) * 0.06;
        ringMesh.scale.setScalar(pulse);
        const ringMat = ringMesh.material as THREE.MeshBasicMaterial;
        const ringHex = snap.wallBlocked
          ? 0xef4444
          : snap.boostActive
            ? 0xfacc15
            : snap.onnxActive
              ? 0x10b981
              : 0x38bdf8;
        ringMat.color.setHex(ringHex);
      }

      // Cập nhật vị trí Cổng Checkpoint 3D tương đối theo tọa độ mét quanh Vịt
      const cosLatMap = Math.max(0.2, Math.cos((snap.lat * Math.PI) / 180));
      const mPerDegLng = 111320 * cosLatMap;

      if (checkpointGroup && cpPreviewGroup) {
        const race = snap.race;
        const curGate = race?.active ? race.checkpoints[race.currentIdx] : null;
        if (curGate) {
          const dxM = (curGate.lng - snap.lng) * mPerDegLng;
          // Trục Y trong Mercator hướng về phía Nam, nên North = -dyM
          const dyM = -(curGate.lat - snap.lat) * 111320;
          checkpointGroup.visible = true;
          checkpointGroup.position.set(dxM, dyM, 0);
          if (cpActiveRing) {
            cpActiveRing.rotation.z = nowMs * 0.0022;
            const ringPulse = 1 + Math.sin(nowMs * 0.006) * 0.08;
            cpActiveRing.scale.setScalar(ringPulse);
          }
          if (cpActiveBeacon) {
            (cpActiveBeacon.material as THREE.MeshBasicMaterial).opacity =
              0.18 + Math.sin(nowMs * 0.005) * 0.08;
          }

          const nextGate = race.checkpoints[race.currentIdx + 1];
          if (nextGate) {
            const nxM = (nextGate.lng - snap.lng) * mPerDegLng;
            const nyM = -(nextGate.lat - snap.lat) * 111320;
            cpPreviewGroup.visible = true;
            cpPreviewGroup.position.set(nxM, nyM, 0);
          } else {
            cpPreviewGroup.visible = false;
          }
        } else {
          checkpointGroup.visible = false;
          cpPreviewGroup.visible = false;
        }
      }

      // Mũi tên Radar 3D dẫn hướng về mục tiêu kế tiếp (Cổng Checkpoint hoặc Ngôi Sao gần nhất)
      if (guidanceArrowPivot) {
        if (snap.race?.active) {
          guidanceArrowPivot.visible = true;
          guidanceArrowPivot.rotation.z = (snap.race.nextBearingDeg * Math.PI) / 180;
        } else if (snap.arcade?.active && snap.arcade.hasNearestTarget) {
          guidanceArrowPivot.visible = true;
          guidanceArrowPivot.rotation.z = (snap.arcade.nearestTargetBearingDeg * Math.PI) / 180;
        } else {
          guidanceArrowPivot.visible = false;
        }
      }

      // Sóng Xung Kích 3D mở rộng khi nhấn Q
      if (shockwaveRingMesh) {
        const sw = snap.arcade?.shockwaveSec ?? 0;
        if (sw > 0) {
          const p = 1 - sw / 0.75;
          shockwaveRingMesh.visible = true;
          shockwaveRingMesh.scale.setScalar(1 + p * 8.5);
          (shockwaveRingMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.85);
        } else {
          shockwaveRingMesh.visible = false;
        }
      }

      // Cập nhật 10 Ngôi sao 3D + 3 Power-up 3D + 3 Drone Tuần Tra 3D
      const arc = snap.arcade;
      for (let i = 0; i < arcadeStarMeshes.length; i++) {
        const mesh = arcadeStarMeshes[i];
        const st = arc?.active ? arc.stars[i] : null;
        if (st && !st.collected) {
          mesh.visible = true;
          mesh.position.set(
            (st.lng - snap.lng) * mPerDegLng,
            -(st.lat - snap.lat) * 111320,
            Math.sin(nowMs * 0.005 + i) * 1.1
          );
          mesh.rotation.z = nowMs * 0.003 + i;
        } else {
          mesh.visible = false;
        }
      }

      for (let i = 0; i < arcadePowerupMeshes.length; i++) {
        const mesh = arcadePowerupMeshes[i];
        const pw = arc?.active ? arc.powerups[i] : null;
        if (pw && !pw.collected) {
          mesh.visible = true;
          mesh.position.set(
            (pw.lng - snap.lng) * mPerDegLng,
            -(pw.lat - snap.lat) * 111320,
            Math.sin(nowMs * 0.006 + i * 2) * 1.3
          );
          mesh.rotation.z = nowMs * 0.004;
          const orb = mesh.getObjectByName('orb') as THREE.Mesh | undefined;
          if (orb) {
            const mat = orb.material as THREE.MeshStandardMaterial;
            const hex = pw.kind === 'magnet' ? 0xa855f7 : pw.kind === 'turbo' ? 0xf59e0b : 0x06b6d4;
            mat.color.setHex(hex);
            mat.emissive.setHex(hex);
          }
        } else {
          mesh.visible = false;
        }
      }

      for (let i = 0; i < arcadeDroneMeshes.length; i++) {
        const mesh = arcadeDroneMeshes[i];
        const dr = arc?.active && arc.mode === 'escape' ? arc.drones[i] : null;
        if (dr) {
          mesh.visible = true;
          mesh.position.set(
            (dr.lng - snap.lng) * mPerDegLng,
            -(dr.lat - snap.lat) * 111320,
            dr.altitudeM + Math.sin(nowMs * 0.008 + i) * 0.8
          );
          mesh.rotation.z = (dr.headingDeg * Math.PI) / 180;
          const eye = mesh.getObjectByName('eye') as THREE.Mesh | undefined;
          if (eye) {
            (eye.material as THREE.MeshBasicMaterial).color.setHex(
              dr.stunTimerSec > 0 ? 0xfacc15 : 0xef4444
            );
          }
        } else {
          mesh.visible = false;
        }
      }

      renderer.resetState();
      renderer.render(scene, camera);
      renderer.resetState();

      // Giữ MapLibre repaint liên tục khi Vịt đang ở trong Map để animation 60fps
      mapInstance?.triggerRepaint();
    },

    onRemove() {
      if (originGroup) {
        disposeGroupResources(originGroup);
      }
      renderer?.dispose();
      renderer = null;
      scene = null;
      camera = null;
      originGroup = null;
      groundShadowGroup = null;
      ringMesh = null;
      duckHeadingRoot = null;
      duckVisualPivot = null;
      duckModel = null;
      rigPairs = [];
      jetpackGroup = null;
      flameCones = [];
      sleighGroup = null;
      mapInstance = null;
    },
  };
}
