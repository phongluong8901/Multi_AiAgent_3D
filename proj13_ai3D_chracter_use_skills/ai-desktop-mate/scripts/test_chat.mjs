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

test('local clock handles Vietnamese, calendar rollover and only standalone requests', () => {
  const fixed = new Date(2026, 11, 30, 9, 5);
  const ask = q => core.localClockReply(q, inputs, fixed);
  assert.equal(ask('hôm nay là thứ mấy'), 'Hôm nay là Thứ Tư.');
  assert.equal(ask('  Hom   nay la thu may? '), 'Hôm nay là Thứ Tư.');
  assert.equal(ask('Thứ mấy hôm qua?'), 'Hôm qua là Thứ Ba.');
  assert.equal(ask('Bây giờ là mấy giờ rồi?'), 'Bây giờ là 09:05.');
  assert.equal(core.localClockReply('Ngày mai là ngày mấy?', inputs, new Date(2026, 11, 31)),
    'Ngày mai là ngày ' + new Date(2027, 0, 1).toLocaleDateString('vi-VN') + '.');
  for (const q of ['hôm nay có lịch gì', 'hôm nay là thứ mấy và có lịch gì', 'mấy giờ ở Mỹ',
    'hôm nay thời tiết thế nào', 'mở file hôm nay', 'nhắc tôi lúc mấy giờ', 'hôm nay là thứ mấy tuần trước']) {
    assert.equal(ask(q), undefined, q);
  }
  for (const key of Object.keys(inputs)) {
    assert.equal(core.localClockReply('hôm nay là thứ mấy', { ...inputs, [key]: true }), undefined);
  }
});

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
const listeners = new Map();
const paints = [];
const events = [];
const commands = [];
const requests = [];
let responses = [];
let skillOk = false;
let telemetryDeps;
let installedModels = [];
const tool = 'mcp_docs__export_file';
const routed = [
  { tool_name: tool, pack: 'docs', description: 'export', risk_level: 'low', params: [] },
  { tool_name: 'mcp_docs__publish', pack: 'docs', description: 'publish', risk_level: 'high', params: [] },
];
const invoke = async (command, args) => {
  commands.push(command);
  switch (command) {
    case 'ask_9router_agent': {
      requests.push(structuredClone(args));
      const next = responses.shift();
      if (!next || next instanceof Error) throw next || new Error('Unexpected model call');
      for (const payload of next.statuses || []) {
        listeners.get('llm_router_status')({ payload });
      }
      for (const payload of next.stream || []) {
        listeners.get('llm_stream_token')({ payload });
      }
      if (next.stream) await new Promise(resolve => setTimeout(resolve, 60));
      if (next.failure) throw new Error(next.failure);
      return { endpoint_id: 'mock', transport: 'mock', ...next };
    }
    case 'list_ollama_models': return installedModels;
    case 'ask_ollama_stream': return 'Ollama backup';
    case 'ask_ollama': return '{"local":true}';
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
  listen: async (name, handler) => listeners.set(name, handler),
  setStreamSpeechText: (_full, compact) => paints.push(compact),
  createTelemetryRunner: deps => {
    telemetryDeps = deps;
    return { updateLlmBadge: stub, refreshLlmStatus: stub };
  },
  createHeuristicCommandRouter: () => ({
    tryRunDevMacroWeatherEdgeCommand: async () => null,
    fallbackHeuristicCommandHandler: async () => { commands.push('fallback'); return false; },
  }),
  createLiveWebBuilder: () => ({ tryHandleChatTurn: () => false, handleRawHtmlStreamChunk: () => false, handleRouterStatus: stub }),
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
const load = new Function('require', 'exports', 'window', 'document', 'localStorage', 'setTimeout',
  compile(new URL('../src/backend/assistant.ts', import.meta.url)));
load(dependency, assistant, window, { getElementById: () => null }, { getItem: () => null, removeItem: stub, setItem: stub }, (fn, ms) => ms === 1200 ? 0 : setTimeout(fn, ms));
window.setInterval = stub;
assistant.initAssistant();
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

test('reported weekday question skips cloud, Ollama, memory lookup and skills online and offline', async () => {
  try {
    for (const online of [1, 0]) {
      assistant.routerHealthyCount = online;
      const result = await turn('hôm nay là thứ mấy');
      assert.equal(result.content, core.localClockReply('hôm nay là thứ mấy', inputs));
      assert.equal(result.meta.route_mode, 'clock');
      assert.equal(result.meta.attempts, 0);
      assert.equal(result.meta.model_steps, 0);
      assert.equal(requests.length, 0);
      assert.deepEqual(commands, ['memory_save_chat', 'memory_save_chat']);
      console.log('[BENCH] weekday local handler (mock storage) ms', result.meta.elapsed_ms);
    }
  } finally {
    assistant.routerHealthyCount = 1;
  }
});

test('live first token and batched Vietnamese code arrive before completion', async () => {
  const stream = ['Chào', ' bạn\n\x60\x60\x60js\n', 'const tên = 1;'];
  const reply = await turn('Ví dụ ngắn', { stream, reply: stream.join('') + '\n\x60\x60\x60' });
  assert.equal(paints[0], stream[0]);
  assert.equal(paints[1], stream.join(''));
  assert.equal(reply.meta.stream_chunks, 3);
  assert.ok(reply.meta.first_token_ms >= 0);
});

test('router attempt timings survive failover without provider error details', async () => {
  const { chatLog } = require('../src/core/chatDiagnostics.ts');
  const reply = await turn('Xin chào!', {
    statuses: [
      'Thử 1/3: gemini#1:flash...',
      'gemini#1:flash lỗi (14.2s: timeout private-message) -> xoay endpoint...',
      'Thử 2/3: gemini#2:flash...',
      'gemini#2:flash lỗi (0.3s: HTTP 429: private-message) -> xoay endpoint...',
      'Thử 3/3: gemini#1:lite...',
    ],
    rotated_attempts: 2, latency_ms: 543, endpoint_id: 'gemini#1:lite', reply: 'Chào!',
  });
  const log = chatLog(reply.meta);
  assert.doesNotMatch(log, /private-message/);
  assert.equal(reply.meta.attempts, 3);
  assert.deepEqual(JSON.parse(log).router_attempts, [
    { endpoint: 'gemini#1:flash', ms: 14200, error: 'timeout' },
    { endpoint: 'gemini#2:flash', ms: 300, error: 'rate_limit' },
    { endpoint: 'gemini#1:lite', ms: 543 },
  ]);
});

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

test('general answers preserve history and preferences, skipping the tool and desktop prompt', async () => {
  for (const query of ['Vì sao bầu trời có màu xanh?', 'RAM là gì?', 'Explain programming', '19 * (7 + 5)', 'Dịch đoạn trên sang tiếng Anh']) {
    const result = await turn(query, { reply: 'Example answer.' });
    assert.equal(result.meta.route_mode, 'answer', query);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].preferred, null);
    assert.ok(!('maxAttempts' in requests[0]));
    assert.equal(requests[0].tools, null);
    assert.ok(requests[0].messages.length > 1);
    assert.equal(requests[0].messages.at(-1).content, query);
    assert.match(requests[0].systemPrompt, /KEEP_RULE/);
    assert.doesNotMatch(requests[0].systemPrompt, /MOCK CATALOG|TOOL:|pack_pipeline/);
    for (const cmd of ['pack_route_skills', 'memory_search_hybrid', 'schedule_note_list', 'cog_build_context', 'memory_get_insights']) {
      assert.ok(!commands.includes(cmd), cmd);
    }
  }
});

test('live data, action requests, files and ambiguous follow-ups retain tool access', () => {
  for (const query of ['Giá Bitcoin bao nhiêu?', 'Hôm nay có lịch gì?', 'Tạo bảng lương', 'Thời tiết Đà Nẵng thế nào?',
    'Bạn mở chrome được không?', 'Đọc file này', 'tìm MCP', 'kiểm tra RAM', 'tiếp đi', 'ok']) {
    assert.ok(core.planChatTurn(query, inputs).topK > 0, query);
  }
  for (const key of Object.keys(inputs)) assert.ok(core.planChatTurn('Giải thích?', { ...inputs, [key]: true }).topK > 0);
});

test('ambiguous chat defers lookup and can still unlock and execute a skill', async () => {
  await turn('Tiếp đi', { reply: 'Test' });
  assert.deepEqual(requests[0].tools.map(t => t.name), ['discover_tools']);
  assert.ok(!commands.includes('pack_route_skills'));
  skillOk = true;
  const reply = await turn('Làm tiếp như trên', call('discover_tools', { query: 'export' }), call(tool), { reply: 'Xong' });
  assert.equal(commands.filter(cmd => cmd === 'pack_route_skills').length, 1);
  assert.ok(requests[1].tools.some(t => t.name === tool));
  assert.ok(requests[1].tools.some(t => t.name === 'pack_pipeline'));
  assert.equal(reply.meta.trace[0].ok, true);
});

test('API pool always runs before Ollama, including legacy local mode and short greetings', async () => {
  const original = assistant.llmRouteMode;
  telemetryDeps.setIsOllamaOnline(true);
  try {
    for (const route of ['gemini', 'auto', 'local']) {
      assistant.setLlmRouteMode(route);
      const reply = await turn('Chào!', { reply: 'API', rotated_attempts: 3 });
      assert.equal(requests[0].preferred, route === 'gemini' ? assistant.geminiModel : null);
      assert.equal(reply.content, 'API');
      assert.equal(reply.meta.attempts, 4);
      assert.ok(!commands.includes('ask_ollama_stream'));
    }
  } finally {
    assistant.setLlmRouteMode(original);
    telemetryDeps.setIsOllamaOnline(false);
  }
});

test('only an exhausted pool enables local fallback and the log includes every attempt', async () => {
  telemetryDeps.setIsOllamaOnline(true);
  try {
    const result = await turn('Chào!', {
      statuses: [
        'model1 lỗi (6.012s: timeout) -> xoay endpoint...',
        'model2 lỗi (0.243s: HTTP model_decommissioned) -> xoay endpoint...',
        'model3 lỗi (0.321s: HTTP 429) -> dừng...',
      ],
      failure: '[ROUTER_EXHAUSTED:3] HTTP 429',
    });
    assert.equal(result.meta.attempts, 4);
    assert.equal(result.meta.engine, 'Local');
    assert.equal(result.content, 'Ollama backup');
    assert.deepEqual(result.meta.router_attempts.map(a => a.error), ['timeout', 'model_retired', 'rate_limit', undefined]);
    assert.deepEqual(commands.filter(cmd => cmd.startsWith('ask_')), ['ask_9router_agent','ask_ollama_stream']);
    assert.equal(result.meta.router_attempts[2].ms, 321);
    assert.equal(result.meta.transport, 'ollama-stream');
    assistant.routerHealthyCount = 0;
    const empty = await turn('Chào!', { failure: '[ROUTER_EXHAUSTED:0] empty' });
    assert.equal(empty.meta.attempts, 1);
    assert.deepEqual(commands.filter(cmd => cmd.startsWith('ask_')), ['ask_9router_agent','ask_ollama_stream']);
  } finally {
    assistant.routerHealthyCount = 1;
    telemetryDeps.setIsOllamaOnline(false);
  }
});

test('local availability is rechecked only after the pool is exhausted', async () => {
  installedModels = ['qwen2.5:1.5b'];
  telemetryDeps.setIsOllamaOnline(false);
  try {
    const result = await turn('Hi', { failure: '[ROUTER_EXHAUSTED:5] unavailable' });
    assert.equal(result.meta.attempts, 6);
    assert.equal(result.meta.engine, 'Local');
    assert.deepEqual(commands.filter(cmd => cmd.includes('ollama') || cmd.startsWith('ask_')),
      ['ask_9router_agent', 'list_ollama_models', 'ask_ollama_stream']);
  } finally {
    telemetryDeps.setIsOllamaOnline(false);
    installedModels = [];
  }
});

test('partial streams, refusals, cancellation and unconfirmed errors never launch local generation', async () => {
  telemetryDeps.setIsOllamaOnline(true);
  try {
    for (const failure of ['[ROUTER_REJECTED] safety', 'USER_ABORTED', 'Network unavailable']) {
      await turn('Chào!', { failure });
      assert.ok(!commands.includes('ask_ollama_stream'));
    }
    const cut = await turn('Giải thích hiện tượng quang hợp', { stream: ['Phản hồi đang viết'], failure: '[STREAM_INTERRUPTED] WinHTTP' });
    assert.match(cut.content, /Phản hồi đang viết/);
    assert.match(cut.content, /Gián đoạn/);
    assert.ok(!commands.includes('ask_ollama_stream') && !commands.includes('fallback'));
  } finally {
    telemetryDeps.setIsOllamaOnline(false);
  }
});

test('desktop and skill planners wait for pool exhaustion before local JSON generation', async () => {
  const planner = {};
  new Function('require', 'exports', compile(new URL('../src/backend/routerJson.ts', import.meta.url)))(dependency, planner);
  const ask = () => planner.askRouterJson('system', 'test', '', '', () => 'local');
  commands.length = 0;
  responses = [{reply:'{}'}, {failure:'[ROUTER_REJECTED] safety'}, {failure:'[ROUTER_EXHAUSTED:4] quota'}];
  assert.equal(await ask(), '{}');
  await assert.rejects(ask, /REJECTED/);
  assert.equal(await ask(), '{"local":true}');
  assert.deepEqual(commands, ['ask_9router_agent','ask_9router_agent','ask_9router_agent','ask_ollama']);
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
