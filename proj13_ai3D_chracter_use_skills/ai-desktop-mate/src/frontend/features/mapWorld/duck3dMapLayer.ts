import * as THREE from 'three';
import * as maplibregl from 'maplibre-gl';
import { appState } from '../../../core/state';
import { getMapRigSource } from '../../../characters/microduck/microduckRealModel';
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
    const rig = appState.builtinModelType === 'microduck' ? getMapRigSource() : null;
    const sig =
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
