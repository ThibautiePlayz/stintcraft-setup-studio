export type GameId = 'iracing' | 'lmu';

let override: GameId | null = null;

/** Test hook: force a game when there is no browser location. */
export function setActiveGame(game: GameId | null): void {
  override = game;
}

/** Detect the game from the page path. iRacing is the default. */
export function activeGame(): GameId {
  if (override) return override;
  if (typeof window === 'undefined') return 'iracing';
  try {
    const path = window.location.pathname.toLowerCase();
    const search = window.location.search.toLowerCase();
    if (
      path.endsWith('/lmu.html') ||
      path.endsWith('/lmu/') ||
      path.includes('/lmu/') ||
      path.endsWith('/drop-lmu.html') ||
      /(?:^|[?&])game=lmu(?:&|$)/.test(search)
    ) {
      return 'lmu';
    }
  } catch {
    // Fall back to iRacing.
  }
  return 'iracing';
}

export function isLmu(): boolean {
  return activeGame() === 'lmu';
}

export function isIracing(): boolean {
  return activeGame() === 'iracing';
}

export function studioPageHref(): string {
  return isLmu() ? 'lmu.html' : 'index.html';
}

export function dropPageHref(): string {
  return isLmu() ? 'drop-lmu.html' : 'drop.html';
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
