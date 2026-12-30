import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
require.extensions['.ts'] = (mod, file) => mod._compile(compile(file), file);
const core = require('../src/backend/chatTurn.ts');
const { isParallelSafeTool, ToolCircuitBreaker } = require('../src/backend/reactGuards.ts');
const { stableMarkdownLength, createMarkdownStream } = require('../src/frontend/features/streamMarkdown.ts');
const inputs = { hasPinnedFiles: false, hasUserImages: false, wantLiveWebApp: false };

test('only standalone greetings skip retrieval and tools', () => {
  for (const text of ['Xin chào!', 'hello Duck', 'cảm ơn nhé', 'Bạn khỏe không?']) {
    const plan = core.planChatTurn(text, inputs);
    assert.equal(plan.topK, 0);
    assert.equal(plan.maxSteps, 1);
    for (const key of Object.keys(inputs)) {
      assert.equal(core.planChatTurn(text, { ...inputs, [key]: true }).casual, false);
    }
  }
  for (const text of ['hi, mở file', 'ok', 'tiếp đi', 'cảm ơn, gửi giúp mình', 'bạn nhớ gì về tôi?']) {
    assert.equal(core.planChatTurn(text, inputs).casual, false);
  }
  assert.equal(core.planChatTurn('tìm MCP', inputs).topK, 6);
  assert.equal(core.planChatTurn('phân tích sâu', inputs).mode, 'deep');
});

test('local model retains the user request after several tool rounds', () => {
  const messages = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: String(i) }));
  assert.deepEqual(core.localAgentMessages(messages, 5), [messages[5], ...messages.slice(-4)]);
  assert.deepEqual(core.localAgentMessages(messages), messages.slice(-6));
});

test('tool identity ignores object key order but preserves arrays and read-after-write', () => {
  const a = { query: 'A', extra: { x: 1, y: 2 } };
  const b = { extra: { y: 2, x: 1 }, query: 'A' };
  const name = 'mcp_docs__read_doc';
  const native = { name, args: a, id: '1' };
  const tag = { tool: 'pack_skill', params: { name, args: b } };
  assert.equal(core.mergeToolCalls([native, native], [tag], new Set([name])).length, 1);
  assert.notEqual(core.argumentKey({ a: [1,2] }), core.argumentKey({ a: [2,1] }));
  assert.equal(core.mergeToolCalls([native, { name: 'save', args: {} }, native], [], new Set()).length, 3);
  const breaker = new ToolCircuitBreaker();
  breaker.recordOutcome(name, a, false, 'invalid');
  assert.ok(breaker.checkBeforeRun(name, b).blocked);
  assert.ok(isParallelSafeTool(name, 'low'));
  for (const tool of ['hardware', 'pack_pipeline', 'mcp_docs__write_doc', 'mcp_docs__delete_file']) {
    assert.equal(isParallelSafeTool(tool, 'low'), false);
  }
});

test('discovery, denial, failures and partial success cannot confirm completion', () => {
  const evidence = new core.TurnEvidence();
  evidence.record('discover_tools', true, 1);
  assert.ok(evidence.canRetryMissingAction);
  assert.equal(evidence.canConfirm, false);
  evidence.record('export', false, 2);
  evidence.record('lookup', true, 2);
  evidence.record('export', true, 2);
  assert.equal(evidence.canConfirm, false);
  assert.equal(evidence.canRetryMissingAction, false);
  evidence.record('export', true, 3);
  assert.ok(evidence.canConfirm);
  evidence.denied = true;
  assert.equal(evidence.canConfirm, false);
});

// Load the real orchestrator with isolated adapters. Only allow pure modules
// through require. No network, user storage, desktop commands or workers.
const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
const events = [];
const commands = [];
const requests = [];
let responses = [];
let skillOk = false;
const tool = 'mcp_docs__export_file';
const routed = [
  { tool_name: tool, pack: 'docs', description: 'export', risk_level: 'low', params: [] },
  { tool_name: 'mcp_docs__publish', pack: 'docs', description: 'publish', risk_level: 'high', params: [] },
];
const invoke = async (command, args) => {
  commands.push(command);
  switch (command) {
    case 'ask_9router_agent': {
      requests.push(args);
      const next = responses.shift();
      if (!next || next instanceof Error) throw next || new Error('Unexpected model call');
      return { endpoint_id: 'mock', transport: 'mock', ...next };
    }
    case 'pack_route_skills': return { routed, prompt_block: 'MOCK CATALOG' };
    case 'pack_execute_skill':
      return { ok: skillOk, tool_name: args.toolName, pack: 'docs', duration_ms: 1,
        summary_text: skillOk ? 'Saved' : 'Failed', error: skillOk ? '' : 'Failed' };
    case 'long_memory_list': return [
      { enabled: true, category: 'rule', title: 'Style', content: 'KEEP_RULE' },
      { enabled: true, category: 'knowledge', content: 'OPTIONAL_FACT' },
    ];
    case 'schedule_note_list':
    case 'memory_search_hybrid': return [];
    case 'open_web_or_app': throw new Error('test: unavailable');
    default: return null;
  }
};
const stub = () => undefined;
const adapters = {
  invoke, appState: { openWindows: [], changeMood: stub, triggerSquash: stub, setState: stub, setExpression: stub },
  createTelemetryRunner: () => ({ updateLlmBadge: stub }),
  createHeuristicCommandRouter: () => ({
    tryRunDevMacroWeatherEdgeCommand: async () => null,
    fallbackHeuristicCommandHandler: async () => { commands.push('fallback'); return false; },
  }),
  createLiveWebBuilder: () => ({ tryHandleChatTurn: () => false }),
  getPinnedChatFiles: () => [], getPinnedAnalyses: () => [], formatPinnedFilesChatTag: () => '',
  buildCustomSkillsPromptBlock: () => '', syncChatPushToCloud: async () => {},
};
const mocks = new Proxy(adapters, { get: (obj, k) => k === 'then' ? undefined : obj[k] ?? stub });
function dependency(id) {
  if (id === '../core/chatDiagnostics') return require('../src/core/chatDiagnostics.ts');
  if (id === '../core/workspaceSession') return require('../src/core/workspaceSession.ts');
  if (['./chatTurn', './reactGuards', './assistantPrompts', './contextCompactor', './commandParsers',
    './assistantToolHelpers', './assistantPromptTexts'].includes(id)) {
    return require('../src/backend/' + id.slice(2) + '.ts');
  }
  return mocks;
}
const assistant = {};
const load = new Function('require', 'exports', 'window', 'document', 'localStorage',
  compile(new URL('../src/backend/assistant.ts', import.meta.url)));
load(dependency, assistant, window, { getElementById: () => null }, { getItem: () => null, removeItem: stub, setItem: stub });
assistant.routerHealthyCount = 1;
for (const role of ['user', 'assistant']) {
  window.addEventListener('duck-ws-' + role + '-message', ev => events.push({ role, ...ev.detail }));
}
window.addEventListener('duck-ws-tool-approval', ev => {
  commands.push('deny:' + ev.detail.toolName);
  window.dispatchEvent(new CustomEvent('duck-ws-tool-approval-decision', {
    detail: { requestId: ev.detail.requestId, decision: 'deny' },
  }));
});
async function turn(prompt, ...replies) {
  events.length = commands.length = requests.length = 0;
  responses = replies;
  await assistant.chatWithLocalLlm(prompt);
  assert.deepEqual(events.map(e => e.role), ['user', 'assistant']);
  assert.equal(responses.length, 0, events[1].content);
  return events[1];
}
const call = (name, args = {}) => ({ tool_calls: [{ name, args, id: '1' }] });

test('greeting keeps preferences, skips expensive calls and ignores stray tool tags', async () => {
  const reply = await turn('Xin chào!', { reply: 'Chào! [TOOL:open_app:{"app":"test"}]' });
  assert.equal(reply.content, 'Chào!');
  assert.equal(reply.meta.route_mode, 'casual');
  assert.equal(requests[0].tools, null);
  assert.match(requests[0].systemPrompt, /KEEP_RULE/);
  assert.doesNotMatch(requests[0].systemPrompt, /OPTIONAL_FACT/);
  for (const name of ['memory_get_insights', 'pack_route_skills', 'memory_search_hybrid', 'schedule_note_list',
    'cog_build_context', 'open_web_or_app']) assert.ok(!commands.includes(name), name);
});

test('discovery alone cannot validate a fabricated success', async () => {
  const reply = await turn('Xuất file báo cáo', call('discover_tools', { query: 'export' }),
    { reply: 'Đã lưu file.' }, { reply: 'Đã lưu file.' });
  assert.match(reply.content, /Chưa có kết quả/);
  assert.doesNotMatch(reply.content, /Đã lưu file/);
  assert.equal(reply.meta.model_steps, 3);
});

test('failed skill is not retried as a missing action, successful call is accepted once', async () => {
  for (skillOk of [false, true]) {
    const result = await turn('Xuất file báo cáo', {
      ...call(tool, { a: 1, b: 2 }),
      reply: '[TOOL:pack_skill:{"tool":"' + tool + '","args":{"b":2,"a":1}}]',
    }, { reply: 'Đã lưu file.' });
    assert.equal(commands.filter(cmd => cmd === 'pack_execute_skill').length, 1);
    assert.equal(result.meta.trace[0].ok, skillOk);
    assert.equal(result.content.includes('Đã lưu file'), skillOk);
  }
});

test('denial in a pipeline stops the entire batch and subsequent actions', async () => {
  const reply = await turn('Xuất file báo cáo', { tool_calls: [
    ...call('pack_pipeline', { steps: [{ tool }, { tool: 'mcp_docs__publish' }] }).tool_calls,
    ...call(tool).tool_calls,
  ] });
  assert.ok(commands.includes('deny:mcp_docs__publish'));
  assert.ok(!commands.includes('pack_execute_pipeline') && !commands.includes('pack_execute_skill'));
  assert.match(reply.content, /từ chối/);
});

test('provider failure after a completed action cannot replay it offline', async () => {
  skillOk = true;
  const reply = await turn('Xuất file báo cáo', call(tool), new Error('test: provider unavailable'));
  assert.equal(commands.filter(cmd => cmd === 'pack_execute_skill').length, 1);
  assert.equal(commands.includes('fallback'), false);
  assert.equal(reply.meta.trace[0].ok, true);
  assert.match(reply.content, /provider unavailable/);
  assert.match(reply.content, /Saved/);
});

test('same conversation can still use normal offline fallback before any tool', async () => {
  const reply = await turn('Giải thích lịch sử', new Error('test: offline'));
  assert.ok(commands.includes('fallback'));
  assert.match(reply.content, /test: offline/);
});

test('failed direct command syncs once to Workspace without a false success', async () => {
  const reply = await turn('mở chrome');
  assert.match(reply.content, /Không mở được/);
  assert.equal(requests.length, 0);
  assert.equal(commands.filter(cmd => cmd === 'open_web_or_app').length, 1);
});

test('copy log distinguishes sources and excludes private data', () => {
  const { chatLog } = require('../src/core/chatDiagnostics.ts');
  const log = chatLog({ engine: 'sk-private', user_prompt: 'private', trace: [
    { tool: 'mcp_docs__read', pack: 'mcp_docs', ok: false, error: 'HTTP 429 private', args: { token: 'private' } },
    { tool: 'search', pack: 'local', ok: true, created_files: ['private'] },
  ] });
  assert.ok(!log.includes('private'));
  assert.deepEqual(JSON.parse(log).tools.map(t => t.source), ['MCP', 'Skill']);
  assert.equal(JSON.parse(log).tools[0].error, 'rate_limit');
});

test('stream commits stable blocks, keeps fenced code together and resets on correction', () => {
  const fence = 'a\r\n\r\n```js\nx\n\ny';
  assert.equal(stableMarkdownLength(fence), 5);
  const tail = { style: {}, insertAdjacentHTML: (_, html) => { prefix += html; } };
  let prefix = '', parsed = 0;
  globalThis.document = { createElement: () => tail };
  const render = createMarkdownStream({ replaceChildren: () => { prefix = ''; } }, text => {
    parsed += text.length;
    return text;
  });
  delete globalThis.document;
  const answer = '012345678901234567\n\n'.repeat(200);
  let baseline = 0;
  for (let i = 10; i <= answer.length; i += 10) {
    render(answer.slice(0, i));
    baseline += i;
  }
  assert.equal(prefix, answer);
  assert.ok(parsed < baseline / 10);
  console.log('[BENCH] Markdown characters processed for 400 snapshots', { baseline, parsed });
  render('New answer');
  assert.equal(prefix, '');
  assert.match(tail.innerHTML, /^New answer/);
});
