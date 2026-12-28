export interface MicroDuckEmbedOptions {
  lipSyncDataUrl: string;
  exprDataUrl: string;
  size?: number;
  greeting?: string;
}

const EMBED_START = '<!-- MICRODUCK_AVATAR_EMBED_START -->';
const EMBED_END = '<!-- MICRODUCK_AVATAR_EMBED_END -->';

export function buildMicroDuckWebComponentSnippet(opts: MicroDuckEmbedOptions): string {
  const size = Math.max(44, Math.min(112, Math.round(opts.size ?? 64)));
  const greeting = (opts.greeting || 'Quạc! MicroDuck đã sẵn sàng hỗ trợ trong web app này!').replace(
    /'/g,
    "\\'"
  );
  // Escape closing script tags defensively
  const lipUrl = opts.lipSyncDataUrl.replace(/<\//g, '<\\/');
  const exprUrl = opts.exprDataUrl.replace(/<\//g, '<\\/');

  return `${EMBED_START}
<script data-microduck-avatar-embed="1">
(function () {
  if (customElements.get('microduck-avatar')) return;
  const LIP_URL = '${lipUrl}';
  const EXPR_URL = '${exprUrl}';
  const EXPR_INDEX = {
    neutral: 0,
    talk: 1,
    happy: 2,
    surprised: 3,
    sad: 4,
    wink: 5,
    angry: 6,
    thinking: 7,
    excited: 2
  };
  const CYCLE = ['happy', 'wink', 'surprised', 'thinking', 'neutral'];

  class MicroDuckAvatarElement extends HTMLElement {
    constructor() {
      super();
      this._expr = 'happy';
      this._aiState = 'idle';
      this._talking = false;
      this._talkTimer = null;
      this._bubbleTimer = null;
      this._actionTimer = null;
      this._cycleIdx = 0;
      const root = this.attachShadow({ mode: 'open' });
      const sz = Number(this.getAttribute('size')) || ${size};
      root.innerHTML = \`
        <style>
          :host {
            position: fixed;
            right: 16px;
            bottom: 16px;
            z-index: 99999;
            display: inline-block;
            user-select: none;
            font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
          }
          .wrap { position: relative; width: \${sz}px; height: \${sz}px; }
          .ring {
            position: absolute;
            inset: -5px;
            border-radius: 50%;
            border: 2px solid transparent;
            pointer-events: none;
            opacity: 0;
            transition: opacity 0.2s ease, border-color 0.2s ease;
          }
          .wrap.ai-listening .ring {
            opacity: 1;
            border-color: rgba(34, 211, 238, 0.85);
            animation: mdPulseRing 1.2s ease-out infinite;
          }
          .wrap.ai-thinking .ring {
            opacity: 1;
            border-color: rgba(168, 85, 247, 0.9) transparent rgba(56, 189, 248, 0.9) transparent;
            animation: mdSpinRing 0.95s linear infinite;
          }
          .wrap.ai-speaking .ring {
            opacity: 1;
            border-color: rgba(56, 189, 248, 0.85);
            animation: mdSpeakRing 0.55s ease-in-out infinite alternate;
          }
          .wrap.ai-success .ring {
            opacity: 1;
            border-color: rgba(16, 185, 129, 0.92);
            box-shadow: 0 0 14px rgba(16, 185, 129, 0.45);
          }
          .wrap.ai-error .ring {
            opacity: 1;
            border-color: rgba(239, 68, 68, 0.92);
            box-shadow: 0 0 14px rgba(239, 68, 68, 0.45);
          }
          .btn {
            width: 100%; height: 100%; padding: 0; border-radius: 50%;
            border: 2px solid rgba(125, 211, 252, 0.72);
            background-color: #0f172a;
            background-image: url(\${EXPR_URL});
            background-size: \${sz * 8}px \${sz}px;
            background-position: -\${sz * 2}px 0;
            background-repeat: no-repeat;
            box-shadow: 0 10px 26px rgba(2, 6, 23, 0.45), 0 0 0 3px rgba(56, 189, 248, 0.16);
            cursor: grab;
            transition: transform 0.16s ease, box-shadow 0.16s ease;
          }
          .btn:hover { transform: scale(1.06); box-shadow: 0 12px 30px rgba(14, 165, 233, 0.35); }
          .btn:active { cursor: grabbing; transform: scale(0.97); }
          .btn.is-talking {
            background-image: url(\${LIP_URL});
            background-position: 0 0;
            animation: mdLipSync 0.68s steps(8) infinite;
          }
          .btn.act-nod { animation: mdNod 0.72s ease-in-out 2; }
          .btn.act-shake { animation: mdShake 0.62s ease-in-out 2; }
          .btn.act-boop { animation: mdBoop 0.56s ease-in-out 2; }
          .btn.act-laugh { animation: mdLaugh 0.42s ease-in-out 4; }
          .btn.act-peek { animation: mdPeek 1.1s ease-in-out 1; }
          @keyframes mdLipSync {
            from { background-position: 0 0; }
            to { background-position: -\${sz * 8}px 0; }
          }
          @keyframes mdPulseRing {
            0% { transform: scale(0.94); opacity: 0.9; }
            100% { transform: scale(1.24); opacity: 0; }
          }
          @keyframes mdSpinRing {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          @keyframes mdSpeakRing {
            from { transform: scale(0.98); opacity: 0.55; }
            to { transform: scale(1.1); opacity: 1; }
          }
          @keyframes mdNod {
            0%, 100% { transform: translateY(0) rotate(0deg); }
            45% { transform: translateY(5px) rotate(-4deg); }
          }
          @keyframes mdShake {
            0%, 100% { transform: translateX(0) rotate(0deg); }
            25% { transform: translateX(-6px) rotate(-8deg); }
            75% { transform: translateX(6px) rotate(8deg); }
          }
          @keyframes mdBoop {
            0%, 100% { transform: scale(1); }
            45% { transform: scale(1.14) translateY(3px); }
          }
          @keyframes mdLaugh {
            0%, 100% { transform: translateY(0) rotate(0deg); }
            50% { transform: translateY(-5px) rotate(6deg); }
          }
          @keyframes mdPeek {
            0%, 100% { transform: scale(1) rotate(0deg); }
            45% { transform: scale(1.12) rotate(12deg); }
          }
          .bubble {
            position: absolute;
            right: 0;
            bottom: calc(100% + 8px);
            max-width: 230px;
            padding: 6px 10px;
            border-radius: 10px;
            background: rgba(15, 23, 42, 0.94);
            color: #f1f5f9;
            border: 1px solid rgba(56, 189, 248, 0.42);
            font-size: 11.5px;
            line-height: 1.38;
            box-shadow: 0 10px 24px rgba(2, 6, 23, 0.4);
            opacity: 0;
            pointer-events: none;
            transform: translateY(4px);
            transition: opacity 0.16s ease, transform 0.16s ease;
            white-space: normal;
          }
          .bubble.show { opacity: 1; transform: translateY(0); }
        </style>
        <div class="wrap ai-idle">
          <div class="ring" part="ring"></div>
          <div class="bubble" part="bubble"></div>
          <button class="btn" type="button" aria-label="MicroDuck 3D Assistant"></button>
        </div>
      \`;
      this._sz = sz;
      this._wrap = root.querySelector('.wrap');
      this._btn = root.querySelector('.btn');
      this._bubble = root.querySelector('.bubble');
      this._bindInteractions();
    }

    _bindInteractions() {
      let dragging = false, moved = false, sx = 0, sy = 0, ol = 0, ot = 0;
      this._btn.addEventListener('pointerdown', (e) => {
        dragging = true; moved = false; sx = e.clientX; sy = e.clientY;
        const r = this.getBoundingClientRect();
        ol = r.left; ot = r.top;
        this._btn.setPointerCapture(e.pointerId);
      });
      this._btn.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.hypot(dx, dy) > 5) moved = true;
        if (!moved) return;
        const nx = Math.max(8, Math.min(window.innerWidth - this._sz - 8, ol + dx));
        const ny = Math.max(8, Math.min(window.innerHeight - this._sz - 8, ot + dy));
        this.style.left = nx + 'px';
        this.style.top = ny + 'px';
        this.style.right = 'auto';
        this.style.bottom = 'auto';
      });
      this._btn.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        try { this._btn.releasePointerCapture(e.pointerId); } catch {}
      });
      this._btn.addEventListener('click', () => {
        if (moved) return;
        const next = CYCLE[this._cycleIdx++ % CYCLE.length];
        this.setExpression(next);
        this.playAction('boop');
        this.speak('${greeting}');
      });
    }

    setExpression(name) {
      const idx = Object.prototype.hasOwnProperty.call(EXPR_INDEX, name) ? EXPR_INDEX[name] : 2;
      this._expr = name;
      if (!this._talking) {
        this._btn.style.backgroundImage = 'url(' + EXPR_URL + ')';
        this._btn.style.backgroundPosition = (-idx * this._sz) + 'px 0';
      }
      return this;
    }

    playAction(actionName) {
      const allowed = ['nod', 'shake', 'boop', 'laugh', 'peek'];
      const act = allowed.includes(actionName) ? actionName : 'boop';
      this._btn.classList.remove('act-nod', 'act-shake', 'act-boop', 'act-laugh', 'act-peek');
      void this._btn.offsetWidth;
      this._btn.classList.add('act-' + act);
      if (this._actionTimer) clearTimeout(this._actionTimer);
      this._actionTimer = setTimeout(() => {
        this._btn.classList.remove('act-' + act);
      }, 1500);
      return this;
    }

    setAiState(stateName) {
      const st = ['idle', 'listening', 'thinking', 'speaking', 'success', 'error'].includes(stateName)
        ? stateName
        : 'idle';
      this._aiState = st;
      this._wrap.className = 'wrap ai-' + st;
      if (st === 'idle') {
        this.stopTalking();
        this.setExpression('neutral');
      } else if (st === 'listening') {
        this.stopTalking();
        this.setExpression('surprised');
        this.playAction('peek');
      } else if (st === 'thinking') {
        this.stopTalking();
        this.setExpression('thinking');
      } else if (st === 'speaking') {
        this.startTalking(0);
      } else if (st === 'success') {
        this.stopTalking();
        this.setExpression('happy');
        this.playAction('nod');
      } else if (st === 'error') {
        this.stopTalking();
        this.setExpression('angry');
        this.playAction('shake');
      }
      return this;
    }

    startTalking(durationMs) {
      this._talking = true;
      this._btn.classList.add('is-talking');
      if (this._talkTimer) clearTimeout(this._talkTimer);
      if (durationMs && durationMs > 0) {
        this._talkTimer = setTimeout(() => this.stopTalking(), durationMs);
      }
      return this;
    }

    stopTalking() {
      this._talking = false;
      this._btn.classList.remove('is-talking');
      if (this._talkTimer) { clearTimeout(this._talkTimer); this._talkTimer = null; }
      this.setExpression(this._expr || 'happy');
      return this;
    }

    speak(text) {
      const msg = String(text || '').trim();
      if (!msg) return this;
      const ms = Math.min(4800, Math.max(1200, msg.length * 52));
      this._bubble.textContent = msg;
      this._bubble.classList.add('show');
      this._wrap.className = 'wrap ai-speaking';
      this.startTalking(ms);
      if (this._bubbleTimer) clearTimeout(this._bubbleTimer);
      this._bubbleTimer = setTimeout(() => {
        this._bubble.classList.remove('show');
        this._wrap.className = 'wrap ai-' + (this._aiState || 'idle');
      }, ms + 600);
      return this;
    }
  }

  customElements.define('microduck-avatar', MicroDuckAvatarElement);
  window.addEventListener('DOMContentLoaded', () => {
    const el = document.querySelector('microduck-avatar');
    if (el) window.MicroDuckAvatar = el;
  });
})();
</script>
<microduck-avatar size="${size}"></microduck-avatar>
<script data-microduck-avatar-bind="1">
  (function () {
    const el = document.querySelector('microduck-avatar');
    if (el) window.MicroDuckAvatar = el;
  })();
</script>
${EMBED_END}`;
}

export function injectMicroDuckAvatarIntoHtml(html: string, snippet: string): string {
  const startIdx = html.indexOf(EMBED_START);
  const endIdx = html.indexOf(EMBED_END);
  let clean = html;
  if (startIdx >= 0 && endIdx > startIdx) {
    clean = html.slice(0, startIdx) + html.slice(endIdx + EMBED_END.length);
  }
  const closeBody = clean.lastIndexOf('</body>');
  if (closeBody >= 0) {
    return clean.slice(0, closeBody) + '\n' + snippet + '\n' + clean.slice(closeBody);
  }
  return clean + '\n' + snippet;
}

export function buildStandaloneDemoHtml(opts: MicroDuckEmbedOptions): string {
  const snippet = buildMicroDuckWebComponentSnippet(opts);
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Circular 3D Head Avatar — Embeddable AI Web Component</title>
  <style>
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
      background: radial-gradient(circle at top, #1e293b, #020617);
      color: #f1f5f9; font-family: 'Segoe UI', system-ui, sans-serif;
    }
    .card {
      width: min(620px, 100%); padding: 22px; border-radius: 18px;
      background: rgba(15, 23, 42, 0.88); border: 1px solid rgba(56, 189, 248, 0.3);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    h1 { margin: 0 0 8px; font-size: 18px; color: #7dd3fc; }
    h2 { margin: 12px 0 6px; font-size: 12.5px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.4px; }
    p { margin: 0 0 12px; font-size: 13px; color: #cbd5e1; line-height: 1.5; }
    .row { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 10px; }
    button {
      padding: 7px 11px; border-radius: 9px; border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(30, 41, 59, 0.85); color: #f8fafc; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    button:hover { border-color: #38bdf8; background: rgba(56, 189, 248, 0.2); }
    input {
      flex: 1; min-width: 180px; padding: 8px 10px; border-radius: 9px;
      border: 1px solid rgba(148, 163, 184, 0.35); background: #0f172a; color: #f8fafc; font-size: 12.5px;
    }
    code { color: #fde68a; background: rgba(15, 23, 42, 0.9); padding: 2px 6px; border-radius: 6px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>&lt;microduck-avatar&gt; — Standalone AI Web Component</h1>
    <p>Nút Đầu Tròn 3D ở góc dưới bên phải hỗ trợ đầy đủ API: <code>setAiState()</code>, <code>playAction()</code>, <code>setExpression()</code>, <code>startTalking()</code>, <code>speak(text)</code>.</p>
    <h2>Trạng thái AI chuẩn</h2>
    <div class="row">
      <button onclick="MicroDuckAvatar.setAiState('idle')">AI Idle</button>
      <button onclick="MicroDuckAvatar.setAiState('listening')">AI Listening</button>
      <button onclick="MicroDuckAvatar.setAiState('thinking')">AI Thinking</button>
      <button onclick="MicroDuckAvatar.setAiState('speaking')">AI Speaking</button>
      <button onclick="MicroDuckAvatar.setAiState('success')">AI Success</button>
      <button onclick="MicroDuckAvatar.setAiState('error')">AI Error</button>
    </div>
    <h2>Hành động một nhịp</h2>
    <div class="row">
      <button onclick="MicroDuckAvatar.playAction('nod')">Gật đồng ý</button>
      <button onclick="MicroDuckAvatar.playAction('shake')">Lắc từ chối</button>
      <button onclick="MicroDuckAvatar.playAction('boop')">Gõ kính</button>
      <button onclick="MicroDuckAvatar.playAction('laugh')">Cười hả hê</button>
      <button onclick="MicroDuckAvatar.playAction('peek')">Tò mò soi</button>
    </div>
    <h2>Biểu cảm &amp; Lip-Sync</h2>
    <div class="row">
      <button onclick="MicroDuckAvatar.setExpression('happy')">Vui vẻ</button>
      <button onclick="MicroDuckAvatar.setExpression('wink')">Nháy mắt</button>
      <button onclick="MicroDuckAvatar.setExpression('surprised')">Ngạc nhiên</button>
      <button onclick="MicroDuckAvatar.setExpression('thinking')">Suy nghĩ</button>
      <button onclick="MicroDuckAvatar.setExpression('sad')">Buồn</button>
      <button onclick="MicroDuckAvatar.setExpression('angry')">Quyết tâm</button>
    </div>
    <div class="row">
      <input id="txt" value="Xin chào! Tớ đang chạy dưới dạng Web Component AI độc lập!" />
      <button onclick="MicroDuckAvatar.speak(document.getElementById('txt').value)">Phát lời nói</button>
    </div>
  </div>
  ${snippet}
</body>
</html>`;
}
