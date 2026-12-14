/**
 * Lightweight lazy-loading bridge for backend/toolForge.ts (72 KB) & cloudHubClient.ts.
 * Keeps Tool Forge + Cloud Hub out of the initial index-*.js startup bundle.
 */
import type { CustomSkillRecord, ToolForgeDraft } from '../core/types';

type ToolForgeMod = typeof import('./toolForge');

let toolForgeMod: ToolForgeMod | null = null;
let toolForgeLoadPromise: Promise<ToolForgeMod> | null = null;
let pendingRuntimeCtx: Parameters<ToolForgeMod['registerToolForgeContext']>[0] | null = null;
let pendingLatestDraft: ToolForgeDraft | null = null;
let hasPendingDraft = false;

export function ensureToolForgeModule(): Promise<ToolForgeMod> {
  if (toolForgeMod) return Promise.resolve(toolForgeMod);
  if (!toolForgeLoadPromise) {
    toolForgeLoadPromise = import('./toolForge').then((m) => {
      toolForgeMod = m;
      if (pendingRuntimeCtx) {
        m.registerToolForgeContext(pendingRuntimeCtx);
      }
      if (hasPendingDraft) {
        m.setLatestToolForgeDraft(pendingLatestDraft);
      }
      return m;
    });
  }
  return toolForgeLoadPromise;
}

export function registerToolForgeContext(
  ctx: Parameters<ToolForgeMod['registerToolForgeContext']>[0]
) {
  pendingRuntimeCtx = ctx;
  if (toolForgeMod) toolForgeMod.registerToolForgeContext(ctx);
}

export function getCachedCustomSkills(): CustomSkillRecord[] {
  return toolForgeMod ? toolForgeMod.getCachedCustomSkills() : [];
}

export function getLatestToolForgeDraft(): ToolForgeDraft | null {
  return toolForgeMod ? toolForgeMod.getLatestToolForgeDraft() : pendingLatestDraft;
}

export function setLatestToolForgeDraft(draft: ToolForgeDraft | null) {
  pendingLatestDraft = draft;
  hasPendingDraft = true;
  if (toolForgeMod) toolForgeMod.setLatestToolForgeDraft(draft);
}

export function parseTriggers(triggersJson: string): string[] {
  if (toolForgeMod) return toolForgeMod.parseTriggers(triggersJson);
  try {
    const arr = JSON.parse(triggersJson || '[]');
    return Array.isArray(arr) ? arr.map((x) => String(x || '').trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function parseExpectedKeywords(kwJson: string): string[] {
  if (toolForgeMod) return toolForgeMod.parseExpectedKeywords(kwJson);
  try {
    const arr = JSON.parse(kwJson || '[]');
    return Array.isArray(arr) ? arr.map((x) => String(x || '').trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function buildCustomSkillsPromptBlock(): string {
  return toolForgeMod ? toolForgeMod.buildCustomSkillsPromptBlock() : '';
}

export function detectToolForgeRequestIntent(
  ...args: Parameters<ToolForgeMod['detectToolForgeRequestIntent']>
): ReturnType<ToolForgeMod['detectToolForgeRequestIntent']> {
  return toolForgeMod ? toolForgeMod.detectToolForgeRequestIntent(...args) : null;
}

export function extractChatContactAndMessage(
  ...args: Parameters<ToolForgeMod['extractChatContactAndMessage']>
): ReturnType<ToolForgeMod['extractChatContactAndMessage']> {
  return toolForgeMod ? toolForgeMod.extractChatContactAndMessage(...args) : null;
}

export function isSendChatSkill(
  ...args: Parameters<ToolForgeMod['isSendChatSkill']>
): boolean {
  return toolForgeMod ? toolForgeMod.isSendChatSkill(...args) : false;
}

export function validateSendChatSkillArgs(
  ...args: Parameters<ToolForgeMod['validateSendChatSkillArgs']>
): ReturnType<ToolForgeMod['validateSendChatSkillArgs']> {
  return toolForgeMod ? toolForgeMod.validateSendChatSkillArgs(...args) : null;
}

export function matchSavedSkillForUserText(
  ...args: Parameters<ToolForgeMod['matchSavedSkillForUserText']>
): ReturnType<ToolForgeMod['matchSavedSkillForUserText']> {
  return toolForgeMod ? toolForgeMod.matchSavedSkillForUserText(...args) : null;
}

export function createBlankToolDraft(
  language: 'powershell' | 'python' = 'powershell'
): ToolForgeDraft {
  if (toolForgeMod) return toolForgeMod.createBlankToolDraft(language);
  void ensureToolForgeModule();
  return {
    id: 'custom_manual_tool',
    name: 'Skill Tùy Chỉnh Mới',
    description: 'Skill tự viết và kiểm chứng trong Sandbox',
    language,
    triggers: ['skill moi', 'custom tool'],
    paramsSchema: [
      {
        name: 'target',
        type: 'string',
        description: 'Tham số đầu vào mẫu',
        required: false,
        default: 'mac dinh',
      },
    ],
    code: language === 'python' ? 'print("KET_QUA: SANDBOX_OK")' : 'Write-Output "KET_QUA: SANDBOX_OK"',
    testArgsJson: JSON.stringify({ target: 'mac dinh' }, null, 2),
    expectedKeywords: ['KET_QUA'],
    sandbox: null,
    liveTest: null,
    liveTestArgsJson: JSON.stringify({ target: 'mac dinh' }, null, 2),
    healLogs: [],
    originalRequest: '',
  };
}

export async function refreshCustomSkills(
  ...args: Parameters<ToolForgeMod['refreshCustomSkills']>
) {
  const m = await ensureToolForgeModule();
  return m.refreshCustomSkills(...args);
}

export async function extractArgsWithLocalLlmIfAvailable(
  ...args: Parameters<ToolForgeMod['extractArgsWithLocalLlmIfAvailable']>
) {
  const m = await ensureToolForgeModule();
  return m.extractArgsWithLocalLlmIfAvailable(...args);
}

export async function runDraftInSandbox(
  ...args: Parameters<ToolForgeMod['runDraftInSandbox']>
) {
  const m = await ensureToolForgeModule();
  return m.runDraftInSandbox(...args);
}

export async function runDraftLiveTest(
  ...args: Parameters<ToolForgeMod['runDraftLiveTest']>
) {
  const m = await ensureToolForgeModule();
  return m.runDraftLiveTest(...args);
}

export async function selfHealDraftWithGemini(
  ...args: Parameters<ToolForgeMod['selfHealDraftWithGemini']>
) {
  const m = await ensureToolForgeModule();
  return m.selfHealDraftWithGemini(...args);
}

export async function forgeNewToolFromRequest(
  ...args: Parameters<ToolForgeMod['forgeNewToolFromRequest']>
) {
  const m = await ensureToolForgeModule();
  return m.forgeNewToolFromRequest(...args);
}

export async function confirmAndSaveToolDraft(
  ...args: Parameters<ToolForgeMod['confirmAndSaveToolDraft']>
) {
  const m = await ensureToolForgeModule();
  return m.confirmAndSaveToolDraft(...args);
}

export async function executeSavedSkillWithSelfHeal(
  ...args: Parameters<ToolForgeMod['executeSavedSkillWithSelfHeal']>
) {
  const m = await ensureToolForgeModule();
  return m.executeSavedSkillWithSelfHeal(...args);
}

export async function buildVerifiedDraftFromAgentTrace(
  ...args: Parameters<ToolForgeMod['buildVerifiedDraftFromAgentTrace']>
) {
  const m = await ensureToolForgeModule();
  return m.buildVerifiedDraftFromAgentTrace(...args);
}

export async function installCommunitySkillFromCloud(
  ...args: Parameters<ToolForgeMod['installCommunitySkillFromCloud']>
) {
  const m = await ensureToolForgeModule();
  return m.installCommunitySkillFromCloud(...args);
}

export async function checkCloudHubHealth(
  ...args: Parameters<ToolForgeMod['checkCloudHubHealth']>
) {
  const m = await ensureToolForgeModule();
  return m.checkCloudHubHealth(...args);
}

export async function deleteCommunitySkill(
  ...args: Parameters<ToolForgeMod['deleteCommunitySkill']>
) {
  const m = await ensureToolForgeModule();
  return m.deleteCommunitySkill(...args);
}

export async function getCloudAuthStatus(
  ...args: Parameters<ToolForgeMod['getCloudAuthStatus']>
) {
  const m = await ensureToolForgeModule();
  return m.getCloudAuthStatus(...args);
}

export async function getCloudHubConfig(
  ...args: Parameters<ToolForgeMod['getCloudHubConfig']>
) {
  const m = await ensureToolForgeModule();
  return m.getCloudHubConfig(...args);
}

export async function listCommunitySkills(
  ...args: Parameters<ToolForgeMod['listCommunitySkills']>
) {
  const m = await ensureToolForgeModule();
  return m.listCommunitySkills(...args);
}

export async function loginWithGoogleOAuth(
  ...args: Parameters<ToolForgeMod['loginWithGoogleOAuth']>
) {
  const m = await ensureToolForgeModule();
  return m.loginWithGoogleOAuth(...args);
}

export async function logoutGoogleOAuth(
  ...args: Parameters<ToolForgeMod['logoutGoogleOAuth']>
) {
  const m = await ensureToolForgeModule();
  return m.logoutGoogleOAuth(...args);
}

export async function openWebChatCompanion(
  ...args: Parameters<ToolForgeMod['openWebChatCompanion']>
) {
  const m = await ensureToolForgeModule();
  return m.openWebChatCompanion(...args);
}

export async function publishLocalSkillToCloud(
  ...args: Parameters<ToolForgeMod['publishLocalSkillToCloud']>
) {
  const m = await ensureToolForgeModule();
  return m.publishLocalSkillToCloud(...args);
}

export async function saveCloudHubConfig(
  ...args: Parameters<ToolForgeMod['saveCloudHubConfig']>
) {
  const m = await ensureToolForgeModule();
  return m.saveCloudHubConfig(...args);
}

export async function getCloudChatSseUrl(
  ...args: Parameters<ToolForgeMod['getCloudChatSseUrl']>
) {
  const m = await ensureToolForgeModule();
  return m.getCloudChatSseUrl(...args);
}

export async function syncChatPullFromCloud(
  ...args: Parameters<ToolForgeMod['syncChatPullFromCloud']>
) {
  const m = await ensureToolForgeModule();
  return m.syncChatPullFromCloud(...args);
}

export async function syncChatPushToCloud(
  ...args: Parameters<ToolForgeMod['syncChatPushToCloud']>
) {
  const m = await ensureToolForgeModule();
  return m.syncChatPushToCloud(...args);
}

export async function syncChatStreamChunkToCloud(
  ...args: Parameters<ToolForgeMod['syncChatStreamChunkToCloud']>
) {
  const m = await ensureToolForgeModule();
  return m.syncChatStreamChunkToCloud(...args);
}

export async function toggleStarCommunitySkill(
  ...args: Parameters<ToolForgeMod['toggleStarCommunitySkill']>
) {
  const m = await ensureToolForgeModule();
  return m.toggleStarCommunitySkill(...args);
}
