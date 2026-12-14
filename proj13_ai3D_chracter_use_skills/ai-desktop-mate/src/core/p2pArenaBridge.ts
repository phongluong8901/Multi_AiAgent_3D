/**
 * Lightweight lazy-loading bridge for p2pArena.ts (92 KB).
 * Keeps P2P Arena out of the initial index-*.js boot chunk while preserving
 * identical synchronous hot-path checks and full async/UI API compatibility.
 */
import type { LanPeerInfo, P2pStatus } from './p2pArena';

export type { LanPeerInfo, P2pStatus };

type P2pMod = typeof import('./p2pArena');

let p2pMod: P2pMod | null = null;
let p2pLoadPromise: Promise<P2pMod> | null = null;
let pendingCallbacks: Parameters<P2pMod['registerP2pCallbacks']> | null = null;

function ensureP2pArena(): Promise<P2pMod> {
  if (p2pMod) return Promise.resolve(p2pMod);
  if (!p2pLoadPromise) {
    p2pLoadPromise = import('./p2pArena').then((m) => {
      p2pMod = m;
      if (pendingCallbacks) {
        m.registerP2pCallbacks(...pendingCallbacks);
      }
      return m;
    });
  }
  return p2pLoadPromise;
}

const DEFAULT_STATUS: P2pStatus = {
  local_ip: '127.0.0.1',
  listen_port: 0,
  local_name: 'Duck',
  room_code: '',
  phase: 'disconnected',
  peer_name: '',
  peer_addr: '',
  peer_body_color: '#38bdf8',
  peer_accent_color: '#facc15',
  pending_peer_name: '',
  pending_peer_addr: '',
  winner_remaining_sec: 0,
  victim_remaining_sec: 0,
  is_sim_mode: false,
};

export function registerP2pCallbacks(
  ...cbs: Parameters<P2pMod['registerP2pCallbacks']>
) {
  pendingCallbacks = cbs;
  if (p2pMod) p2pMod.registerP2pCallbacks(...cbs);
}

export function isP2pSessionActive(): boolean {
  return p2pMod ? p2pMod.isP2pSessionActive() : false;
}

export function isP2pDuelActive(): boolean {
  return p2pMod ? p2pMod.isP2pDuelActive() : false;
}

export function isP2pCombatControlsActive(): boolean {
  return p2pMod ? p2pMod.isP2pCombatControlsActive() : false;
}

export function updateP2pArena(delta: number, elapsed: number) {
  if (p2pMod) p2pMod.updateP2pArena(delta, elapsed);
}

export function getP2pStatusSnapshot(): P2pStatus {
  return p2pMod ? p2pMod.getP2pStatusSnapshot() : DEFAULT_STATUS;
}

export function getP2pCombatVitals(): ReturnType<P2pMod['getP2pCombatVitals']> {
  if (p2pMod) return p2pMod.getP2pCombatVitals();
  return {
    myHp: 100,
    peerHp: 100,
    maxHp: 100,
    myEnergy: 100,
    peerEnergy: 100,
    maxEnergy: 100,
    peerPresentOnMyScreen: false,
    crossScreenAutoMigrate: false,
    liveMouseStreamEnabled: false,
    bulletShieldActive: false,
    bulletShieldEnergy: 100,
    bulletShieldCooldown: 0,
    jetpackActive: false,
    hiddenInWindow: false,
    slidingActive: false,
    skillCooldowns: {},
  };
}

export function setCrossScreenAutoMigrate(enabled: boolean) {
  void ensureP2pArena().then((m) => m.setCrossScreenAutoMigrate(enabled));
}

export function setLiveMouseStreamEnabled(enabled: boolean) {
  void ensureP2pArena().then((m) => m.setLiveMouseStreamEnabled(enabled));
}

export function openUltraViewModal(forceOpen?: boolean) {
  void ensureP2pArena().then((m) => m.openUltraViewModal(forceOpen));
}

export function toggleUltraViewExpand() {
  void ensureP2pArena().then((m) => m.toggleUltraViewExpand());
}

export function triggerP2pBlackHoleHide() {
  void ensureP2pArena().then((m) => m.triggerP2pBlackHoleHide());
}

export function setP2pBulletShield(active: boolean) {
  p2pMod?.setP2pBulletShield(active);
}

export function triggerP2pMove(
  ...args: Parameters<P2pMod['triggerP2pMove']>
) {
  p2pMod?.triggerP2pMove(...args);
}

export function startP2pPkMatch() {
  void ensureP2pArena().then((m) => m.startP2pPkMatch());
}

export function performP2pSkill(
  ...args: Parameters<P2pMod['performP2pSkill']>
) {
  p2pMod?.performP2pSkill(...args);
}

export async function refreshP2pStatus(): Promise<P2pStatus> {
  const m = await ensureP2pArena();
  return m.refreshP2pStatus();
}

export async function initP2pArena() {
  const m = await ensureP2pArena();
  return m.initP2pArena();
}

export async function requestP2pHandshake(targetAddr: string, roomCode: string): Promise<void> {
  const m = await ensureP2pArena();
  return m.requestP2pHandshake(targetAddr, roomCode);
}

export async function respondP2pHandshake(accept: boolean): Promise<void> {
  const m = await ensureP2pArena();
  return m.respondP2pHandshake(accept);
}

export async function startSimPeerTest(): Promise<void> {
  const m = await ensureP2pArena();
  return m.startSimPeerTest();
}

export async function disconnectP2pRoom(): Promise<void> {
  const m = await ensureP2pArena();
  return m.disconnectP2pRoom();
}

export async function emergencyReleaseP2pControl(): Promise<void> {
  const m = await ensureP2pArena();
  return m.emergencyReleaseP2pControl();
}

export async function migrateDuckOutToPeer(exitEdge?: 'left' | 'right'): Promise<void> {
  const m = await ensureP2pArena();
  return m.migrateDuckOutToPeer(exitEdge);
}

export async function recallDuckFromPeer(): Promise<void> {
  const m = await ensureP2pArena();
  return m.recallDuckFromPeer();
}

export async function sendWinnerRemoteCmd(
  ...args: Parameters<P2pMod['sendWinnerRemoteCmd']>
): ReturnType<P2pMod['sendWinnerRemoteCmd']> {
  const m = await ensureP2pArena();
  return m.sendWinnerRemoteCmd(...args);
}
