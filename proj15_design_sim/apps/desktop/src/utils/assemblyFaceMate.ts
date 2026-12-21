import * as THREE from "three";
import type { AssemblySceneItem } from "../types/robocad";

export interface AssemblyFacePick {
  uid: string;
  itemName: string;
  worldPoint: [number, number, number];
  worldNormal: [number, number, number];
  localPoint: [number, number, number];
  localNormal: [number, number, number];
}

export type FaceMateMode = "coincident" | "flush";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function snapDeg(v: number): number {
  const nearest = Math.round(v);
  if (Math.abs(v - nearest) <= 0.08) return nearest;
  return round2(v);
}

/**
 * Compute exact rigid transform (pos_mm, rot_deg) for Part A so that Face A mates
 * with Face B in SolidWorks-style Coincident (opposing normals) or Flush (aligned normals).
 */
export function computeFaceMateTransform(params: {
  itemA: AssemblySceneItem;
  pickA: AssemblyFacePick;
  pickB: AssemblyFacePick;
  mode: FaceMateMode;
  offsetMm: number;
  spinDeg: number;
  alignPoint: boolean;
}): { pos_mm: [number, number, number]; rot_deg: [number, number, number] } {
  const { itemA, pickA, pickB, mode, offsetMm, spinDeg, alignPoint } = params;

  const nB = new THREE.Vector3(...pickB.worldNormal).normalize();
  if (nB.lengthSq() < 1e-6) nB.set(0, 0, 1);

  const targetN = mode === "coincident" ? nB.clone().negate() : nB.clone();

  const eulerCur = new THREE.Euler(
    itemA.rot_deg[0] * DEG2RAD,
    itemA.rot_deg[1] * DEG2RAD,
    itemA.rot_deg[2] * DEG2RAD,
    "XYZ"
  );
  const qCur = new THREE.Quaternion().setFromEuler(eulerCur);

  const nACur = new THREE.Vector3(...pickA.localNormal).applyQuaternion(qCur).normalize();
  if (nACur.lengthSq() < 1e-6) nACur.set(0, 0, 1);

  const dot = Math.max(-1, Math.min(1, nACur.dot(targetN)));
  const qAlign = new THREE.Quaternion();
  if (dot > 0.9999) {
    qAlign.identity();
  } else if (dot < -0.9999) {
    // Antiparallel exact 180 deg flip around an orthogonal cardinal axis
    const ortho =
      Math.abs(nACur.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const axis = new THREE.Vector3().crossVectors(nACur, ortho).normalize();
    qAlign.setFromAxisAngle(axis, Math.PI);
  } else {
    qAlign.setFromUnitVectors(nACur, targetN);
  }

  const qSpin = new THREE.Quaternion().setFromAxisAngle(nB, spinDeg * DEG2RAD);
  const qNew = qSpin.multiply(qAlign).multiply(qCur).normalize();

  const eulerNew = new THREE.Euler().setFromQuaternion(qNew, "XYZ");
  const rotDeg: [number, number, number] = [
    snapDeg(eulerNew.x * RAD2DEG),
    snapDeg(eulerNew.y * RAD2DEG),
    snapDeg(eulerNew.z * RAD2DEG),
  ];

  // Re-evaluate final quaternion from exact rounded Euler angles so position aligns cleanly
  const qFinal = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rotDeg[0] * DEG2RAD, rotDeg[1] * DEG2RAD, rotDeg[2] * DEG2RAD, "XYZ")
  );

  const posACur = new THREE.Vector3(...itemA.pos_mm);
  const pARotWorld = new THREE.Vector3(...pickA.localPoint).applyQuaternion(qFinal).add(posACur);
  const pTarget = new THREE.Vector3(...pickB.worldPoint).addScaledVector(nB, offsetMm);

  const rawDelta = pTarget.sub(pARotWorld);
  const delta = alignPoint ? rawDelta : nB.clone().multiplyScalar(rawDelta.dot(nB));
  const posNew = posACur.add(delta);

  return {
    pos_mm: [round2(posNew.x), round2(posNew.y), round2(posNew.z)],
    rot_deg: rotDeg,
  };
}
