/**
 * Global Application Theme Controller (Dark / Light / System).
 * Persists user preference in localStorage and synchronizes theme state
 * across the main desktop companion UI and embedded Studios.
 */

export type AppThemePreference = 'dark' | 'light' | 'system';
export type ResolvedAppTheme = 'dark' | 'light';

export const APP_THEME_STORAGE_KEY = 'mate_app_theme_pref_v1';
export const APP_THEME_CHANGED_EVENT = 'app-theme-changed';

const ENG_THEME_STORAGE_KEY = 'mate_eng_theme_v1';
const MM_THEME_STORAGE_KEY = 'mate_mm_theme_v1';
const BOOK_THEME_STORAGE_KEY = 'mate_book_theme_v1';

export interface AppThemeChangedDetail {
  preference: AppThemePreference;
  resolved: ResolvedAppTheme;
  syncStudios: boolean;
}

let mediaQueryBound = false;
let currentPref: AppThemePreference = 'dark';
let currentResolved: ResolvedAppTheme = 'dark';

function readStoredPreference(): AppThemePreference {
  try {
    const raw = localStorage.getItem(APP_THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function getAppThemePreference(): AppThemePreference {
  return currentPref;
}

export function getResolvedAppTheme(): ResolvedAppTheme {
  return currentResolved;
}

export function resolveAppTheme(pref: AppThemePreference = currentPref): ResolvedAppTheme {
  if (pref === 'light' || pref === 'dark') {
    return pref;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

function syncSettingsButtons(pref: AppThemePreference, resolved: ResolvedAppTheme): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-app-theme-choice]');
  buttons.forEach((btn) => {
    const choice = btn.dataset.appThemeChoice;
    const isActive = choice === pref;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });

  const badge = document.getElementById('studio-theme-active-badge');
  if (badge) {
    if (pref === 'system') {
      badge.textContent = resolved === 'light' ? '[Hệ thống: Sáng]' : '[Hệ thống: Tối]';
    } else {
      badge.textContent = resolved === 'light' ? '[Nền Sáng]' : '[Nền Tối]';
    }
  }
}

export function applyAppTheme(
  pref: AppThemePreference,
  opts?: { persist?: boolean; syncStudios?: boolean; emitEvent?: boolean }
): ResolvedAppTheme {
  const persist = opts?.persist ?? true;
  const syncStudios = opts?.syncStudios ?? false;
  const emitEvent = opts?.emitEvent ?? true;

  currentPref = pref;
  const resolved = resolveAppTheme(pref);
  currentResolved = resolved;

  if (persist) {
    try {
      localStorage.setItem(APP_THEME_STORAGE_KEY, pref);
    } catch {
      // ignore quota errors
    }
  }

  if (syncStudios) {
    try {
      localStorage.setItem(ENG_THEME_STORAGE_KEY, resolved);
      localStorage.setItem(MM_THEME_STORAGE_KEY, resolved);
      localStorage.setItem(BOOK_THEME_STORAGE_KEY, resolved);
    } catch {
      // ignore quota errors
    }
  }

  const root = document.documentElement;
  root.dataset.appTheme = resolved;
  root.dataset.appThemePref = pref;
  root.style.colorScheme = resolved;

  if (document.body) {
    document.body.classList.toggle('app-theme-light', resolved === 'light');
    document.body.classList.toggle('app-theme-dark', resolved === 'dark');
  }

  syncSettingsButtons(pref, resolved);

  if (emitEvent) {
    window.dispatchEvent(
      new CustomEvent<AppThemeChangedDetail>(APP_THEME_CHANGED_EVENT, {
        detail: { preference: pref, resolved, syncStudios },
      })
    );
  }

  return resolved;
}

export function initAppTheme(onUserSelect?: (pref: AppThemePreference, resolved: ResolvedAppTheme) => void): void {
  const initialPref = readStoredPreference();
  applyAppTheme(initialPref, { persist: false, syncStudios: false, emitEvent: false });

  const container = document.getElementById('studio-theme-segmented');
  if (container && container.dataset.themeBound !== '1') {
    container.dataset.themeBound = '1';
    container.addEventListener('click', (ev) => {
      const target = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-app-theme-choice]');
      if (!target) return;
      const choice = target.dataset.appThemeChoice;
      if (choice !== 'dark' && choice !== 'light' && choice !== 'system') return;
      const resolved = applyAppTheme(choice, {
        persist: true,
        syncStudios: true,
        emitEvent: true,
      });
      onUserSelect?.(choice, resolved);
    });
  }

  if (!mediaQueryBound && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQueryBound = true;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handleSystemChange = () => {
      if (currentPref === 'system') {
        applyAppTheme('system', { persist: false, syncStudios: true, emitEvent: true });
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleSystemChange);
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(handleSystemChange);
    }
  }
}
