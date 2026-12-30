// Only static artwork belongs here. User text is always inserted via textContent.
const paths = {
  chat: '<path d="M21 13a5 5 0 0 1-5 5H9l-5 3v-5a5 5 0 0 1-1-3V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5z"/><path d="M8 10.5h.1m3.9 0h.1m3.9 0h.1" stroke-width="2.7"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  search: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',
  fold: '<path d="m8 5 7 7-7 7"/>',
  file: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 17v-4m4 4v-6m4 6v-3"/>',
  web: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M10 9v11"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M9 15l2 2 4-4"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
  server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.1M7 17.5h.1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  folder: '<path d="M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  send: '<path d="m3 10 18-7-7 18-3-8zM11 13 21 3"/>',
  pulse: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14 0h3m-3-6h3M9 9h6v6H9z"/>',
  summary: '<path d="M4 5h16M4 10h12M4 15h7M4 20h5m5-3 2 2 5-6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>',
  log: '<path d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M8 12h8m-8 4h5"/><rect x="9" y="2" width="6" height="5" rx="1"/>',
  retry: '<path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/>',
  swap: '<path d="M3 7h17l-4-4m5 14H4l4 4"/>',
  edit: '<path d="m4 16 12-12a3 3 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>',
  feedback: '<path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7l-7 4zM8 8h8m-8 4h5"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  restore: '<path d="M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 14A8.8 8.8 0 0 1 10 3.5 8.8 8.8 0 1 0 20.5 14Z"/>',
};

export function chatIcon(name: keyof typeof paths, size = 16) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

export const duckGreeting = `<svg class="dws-hello" viewBox="0 0 182 100" fill="none" aria-hidden="true">
  <ellipse cx="91" cy="90" rx="45" ry="5" fill="#5786ff" opacity=".15"/>
  <circle cx="88" cy="52" r="42" fill="#5786ff" opacity=".12"/>
  <path d="M27 27q0 8-8 8 8 0 8 8 0-8 8-8-8 0-8-8Z" fill="#ffbb46"/>
  <path d="M147 56q0 6-6 6 6 0 6 6 0-6 6-6-6 0-6-6Z" fill="#8a99ff"/>
  <circle cx="41" cy="62" r="3" fill="#59c9ff"/><circle cx="119" cy="9" r="2.5" fill="#a7acff"/>
  <path d="M63 62C49 56 43 63 48 75c5 13 21 17 43 16 16-1 27-6 28-18 0-8-9-16-17-19" fill="#e4efff" stroke="#6784ca" stroke-width="2.4"/>
  <path d="M77 69q-16-5-22 0 5 13 23 10" fill="white" stroke="#9cb4e6" stroke-width="2.3" stroke-linecap="round"/>
  <path d="M76 22q-9-10-4-12 5-2 12 6 2-10 7-8 4 2 1 10 27 0 30 28 4 28-31 29-31 0-32-26-1-18 17-27Z" fill="#fff" stroke="#6784ca" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M59 46Q58 18 85 16q21-2 31 17" stroke="#344da9" stroke-width="6" stroke-linecap="round"/>
  <rect x="53" y="40" width="19" height="27" rx="9" fill="#5785fc" stroke="#344da9" stroke-width="2.5"/>
  <rect x="57" y="45" width="6" height="15" rx="3" fill="#aacaff"/>
  <ellipse cx="87" cy="45" rx="3.6" ry="5" fill="#152a58"/><ellipse cx="110" cy="44" rx="3.5" ry="5" fill="#152a58"/>
  <ellipse cx="81" cy="55" rx="5" ry="2.6" fill="#ffb9b2"/><ellipse cx="115" cy="53" rx="4" ry="2.5" fill="#ffb9b2"/>
  <path d="M91 55q8-9 18-1 6 5-5 8-10 2-15-3-2-2 2-4Z" fill="#ffc04c" stroke="#f28a2f" stroke-width="1.8"/>
  <path d="M64 62q4 12 20 9" stroke="#354c92" stroke-width="2.6"/><rect x="79" y="67" width="11" height="6" rx="3" fill="#354c92"/>
  <path d="M126 25a11 11 0 0 1 11-11h14a11 11 0 0 1 0 22h-13l-9 6 1-9a11 11 0 0 1-4-8Z" fill="#4d78f7"/>
  <path d="M138 25h.1m6 0h.1m6 0h.1" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>
</svg>`;
