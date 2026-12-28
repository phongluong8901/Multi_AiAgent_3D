function attachPanelSearch(panelId: string, inputId: string, placeholder: string) {
  const panel = document.getElementById(panelId);
  const bar = panel?.querySelector('.studio-tabs-bar');
  if (!panel || !bar || panel.querySelector(`#${inputId}`)) return;
  const form = document.createElement('div');
  form.className = 'studio-lookup';
  form.innerHTML = `<input id="${inputId}" type="search" placeholder="${placeholder}" aria-label="Tìm trong mọi thẻ"><button type="button">Tiếp</button><small role="status"></small>`;
  bar.after(form);
  const input = form.querySelector('input')!;
  const status = form.querySelector('small')!;
  const next = form.querySelector('button')!;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  let results: HTMLElement[] = [];
  let index = -1;
  function showMatch() {
    panel!.querySelectorAll('.studio-match').forEach((el) => el.classList.remove('studio-match'));
    if (!results.length) return;
    index = (index + 1) % results.length;
    const row = results[index];
    const tab = row.closest('.studio-tab-pane')?.id;
    if (tab) document.getElementById(tab.replace('studio-tab-', 'tab-btn-studio-'))?.click();
    row.classList.add('studio-match');
    row.scrollIntoView({ block: 'center' });
    status.textContent = index + 1 + ' / ' + results.length;
  }
  input.addEventListener('input', () => {
    const q = norm(input.value.trim());
    results = q
      ? Array.from(panel.querySelectorAll<HTMLElement>('.studio-tab-pane .studio-section > *')).filter(
          (el) => el.style.display !== 'none' && q.split(/\s+/).every((word) => norm(el.textContent || '').includes(word))
        )
      : [];
    status.textContent = q ? 'Không tìm thấy' : '';
    next.disabled = !results.length;
    index = -1;
    showMatch();
  });
  next.onclick = showMatch;
  input.onkeydown = (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      showMatch();
    }
    if (ev.key === 'Escape' && input.value) {
      ev.stopPropagation();
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
  };
}

export function initStudioSearch() {
  attachPanelSearch('studio-panel', 'studio-search', 'Tìm cài đặt hệ thống, giao diện, Dock, AI…');
  attachPanelSearch('character-studio-panel', 'character-studio-search', 'Tìm nhân vật 3D, skin, tuyết, người tuyết, thời tiết, vật lý…');
}
