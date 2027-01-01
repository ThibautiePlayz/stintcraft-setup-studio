export type GameId = 'iracing' | 'lmu';

const GAME_STORAGE_KEY = 'stintcraft.game.v1';

let override: GameId | null = null;

/** Test hook: force a game when there is no browser location. */
export function setActiveGame(game: GameId | null): void {
  override = game;
}

function parseGame(value: string | null | undefined): GameId | null {
  if (!value) return null;
  const clean = value.trim().toLowerCase();
  if (clean === 'lmu') return 'lmu';
  if (clean === 'iracing') return 'iracing';
  return null;
}

/** Read `?game=lmu` or `?game=iracing` from a query string. */
export function gameFromSearch(search: string): GameId | null {
  try {
    return parseGame(new URLSearchParams(search).get('game'));
  } catch {
    return null;
  }
}

/**
 * Detect the game from the page location, then from the saved choice.
 * iRacing is the default. Old LMU page paths still select LMU.
 */
export function activeGame(): GameId {
  if (override) return override;
  if (typeof window === 'undefined') return 'iracing';
  try {
    const path = window.location.pathname.toLowerCase();
    if (
      path.endsWith('/lmu.html') ||
      path.endsWith('/lmu/') ||
      path.includes('/lmu/') ||
      path.endsWith('/drop-lmu.html')
    ) {
      return 'lmu';
    }
    const fromQuery = gameFromSearch(window.location.search);
    if (fromQuery) return fromQuery;
    const stored = parseGame(window.localStorage.getItem(GAME_STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // Fall back to iRacing.
  }
  return 'iracing';
}

/**
 * Switch the app to the other sim in place. The choice goes into the URL
 * and localStorage, so a reload or a later visit keeps the same sim.
 */
export function switchActiveGame(game: GameId): void {
  override = null;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GAME_STORAGE_KEY, game);
  } catch {
    // The URL query still keeps the choice for this session.
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('game', game);
    window.history.replaceState(null, '', url);
  } catch {
    // Ignore history errors in restricted browsers.
  }
}

export function isLmu(): boolean {
  return activeGame() === 'lmu';
}

export function isIracing(): boolean {
  return activeGame() === 'iracing';
}

export function studioPageHref(): string {
  return `./?game=${activeGame()}`;
}

export function dropPageHref(): string {
  return `drop.html?game=${activeGame()}`;
}

export const GAME_TEXT = {
  get simName(): string {
    return isLmu() ? 'Le Mans Ultimate' : 'iRacing';
  },
  get setupExt(): string {
    return isLmu() ? '.svm' : '.sto';
  },
  get setupExtUpper(): string {
    return isLmu() ? 'SVM' : 'STO';
  },
  get readerLabel(): string {
    return isLmu() ? 'SVM reader + writer' : 'STO v3 reader + writer';
  },
  get studioTitle(): string {
    return isLmu() ? 'LMU Setup Studio' : 'iRacing Setup Studio';
  },
  get folderLabel(): string {
    return isLmu() ? 'Le Mans Ultimate Settings' : 'iRacing setups';
  },
  get folderHint(): string {
    return isLmu()
      ? 'UserData/player/Settings'
      : 'Documents/iRacing/setups';
  },
  get garageName(): string {
    return isLmu() ? 'LMU garage' : 'iRacing garage';
  },
};
