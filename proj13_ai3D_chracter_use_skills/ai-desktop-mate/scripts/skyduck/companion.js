(() => {
  const face = document.querySelector('.duck-face');
  const support = document.getElementById('duckSupport');
  const dialog = window.skyduckDialog;
  function after(api, method, fn) {
    const original = api[method];
    if (typeof original !== 'function') return;
    api[method] = function (...args) {
      const result = original.apply(this, args);
      fn(...args);
      return result;
    };
  }
  if (support) {
    const gaze = { x: 0, y: 0 };
    const clamp = n => Math.min(1, Math.max(-1, n));
    window.skyduckPortrait = { face, gaze };
    window.skyduckGaze = (x, y) => {
      if (support.hidden) return;
      const rect = face.getBoundingClientRect();
      gaze.x = clamp((x / devicePixelRatio - rect.left - rect.width / 2) / 480);
      gaze.y = clamp((y / devicePixelRatio - rect.top - rect.height / 2) / 360);
    };
    let timer;
    window.skyduckReact = name => {
      clearTimeout(timer);
      face.dataset.state = support.hidden ? '' : name;
      if (name === 'talk') timer = setTimeout(() => { face.dataset.state = ''; }, 800);
    };
    function syncCompanion() {
      const visible = state.busy && !state.paused;
      if (support.hidden === !visible) return;
      support.hidden = !visible;
      sendIpc({ type: 'companion_visible', visible });
      if (!visible) {
        window.skyduckReact('');
        gaze.x = gaze.y = 0;
      }
      window.dispatchEvent(new Event(visible ? 'skyduck:activate' : 'skyduck:rest'));
    }
    // Both the hotkey and the local pause button update this same class.
    new MutationObserver(syncCompanion).observe(els.hudPill, { attributes: true, attributeFilter: ['class'] });
    syncCompanion();
    support.addEventListener('click', () => document.getElementById('btnDialogToggle').click());
    support.addEventListener('dblclick', event => event.stopPropagation());
    support.setAttribute('aria-expanded', 'false');
    els.cmdInput.setAttribute('aria-label', 'Yêu cầu cho SkyDuck');
    after(window.skyduckPill, 'setDialogVisible', visible => {
      support.setAttribute('aria-expanded', String(visible));
      support.setAttribute('aria-label', visible ? 'Ẩn hội thoại SkyDuck' : 'Mở hội thoại SkyDuck');
      els.btnDialogToggle.setAttribute('aria-pressed', String(visible));
    });
    support.addEventListener('mouseenter', () => { els.telemetry.textContent = support.getAttribute('aria-label'); });
    support.addEventListener('mouseleave', showHint);
    els.statusLbl.setAttribute('role', 'status');
    els.statusLbl.addEventListener('mouseenter', () => { els.telemetry.textContent = els.statusLbl.textContent; });
    els.statusLbl.addEventListener('mouseleave', showHint);
  }
  if (!dialog) return;
  els.footLeft.setAttribute('role', 'status');
  const footRight = document.getElementById('footRight');
  footRight.textContent = 'Ctrl+Alt+Space để nhập';
  els.btnCopyLog.setAttribute('aria-label', 'Sao chép nhật ký');
  document.querySelectorAll('.head-actions button[title]').forEach(button => {
    if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', button.title);
  });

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
  });

  after(dialog, 'showNote', (_, tag) => {
    if (['error', 'quota', 'limit'].includes(tag)) {
      els.chatList.lastElementChild.dataset.tag = 'error';
    }
  });
  after(dialog, 'setBusy', busy => {
    footRight.textContent = busy ? 'Esc để dừng' : 'Ctrl+Alt+Space để nhập';
    els.emptyHint.querySelectorAll('button').forEach(button => { button.disabled = busy; });
  });
})();
