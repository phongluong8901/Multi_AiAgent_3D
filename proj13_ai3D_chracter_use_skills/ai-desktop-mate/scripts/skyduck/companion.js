(() => {
  const face = document.querySelector('.duck-face');
  const support = document.getElementById('duckSupport');
  const dialog = window.skyduckDialog;
  const gaze = { x: 0, y: 0 };
  const clamp = n => Math.min(1, Math.max(-1, n));
  function lookAt(x, y) {
    const rect = face.getBoundingClientRect();
    gaze.x = clamp((x - rect.left - rect.width / 2) / 480);
    gaze.y = clamp((y - rect.top - rect.height / 2) / 360);
  }
  // Win32 reports physical pixels relative to the client area of each window.
  window.skyduckGaze = (x, y) => lookAt(x / devicePixelRatio, y / devicePixelRatio);
  window.addEventListener('pointermove', e => lookAt(e.clientX, e.clientY));
  window.skyduckPortrait = { face, gaze };
  if (support) {
    support.addEventListener('click', () => document.getElementById('btnDialogToggle').click());
    support.addEventListener('dblclick', event => event.stopPropagation());
  }
  if (!dialog) return;

  // Use SkyDuck's draft IPC. The user reviews and submits the request.
  const drafts = {
    ask: 'Giải thích nội dung đang hiển thị trên màn hình.',
    guide: 'Hướng dẫn mình từng bước để ',
  };
  document.querySelectorAll('[data-draft]').forEach(button => {
    button.addEventListener('click', () => {
      const mode = button.dataset.draft;
      if (!state.busy && drafts[mode]) sendIpc({ type: 'draft', mode, text: drafts[mode] });
    });
  });
  // The built-in clear action removes the entire list, including the starters.
  els.btnClear.addEventListener('click', () => {
    if (state.busy || els.chatList.childElementCount) return;
    els.emptyHint.style.display = '';
    els.chatList.append(els.emptyHint);
    react('');
  });

  let timer;
  function react(name, duration = 0) {
    clearTimeout(timer);
    face.dataset.state = name;
    if (duration) timer = setTimeout(() => { face.dataset.state = ''; }, duration);
  }
  function after(method, fn) {
    const original = dialog[method];
    if (typeof original !== 'function') return;
    dialog[method] = function (...args) {
      const result = original.apply(this, args);
      fn(...args);
      return result;
    };
  }
  after('addUser', () => react(''));
  after('appendReply', chunk => react('talk', Math.min(2400, 500 + chunk.length * 22)));
  after('showPrompt', () => react('waiting'));
  after('hidePrompt', () => react(''));
  after('showNote', (_, tag) => {
    if (['error', 'quota', 'limit'].includes(tag)) react('error', 3000);
  });
  after('setBusy', busy => {
    if (busy) react('');
    else if (face.dataset.state === 'talk') react('done', 1500);
  });
})();
