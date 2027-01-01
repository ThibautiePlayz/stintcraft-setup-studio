import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { activeGame, switchActiveGame, type GameId } from './lib/game';
import { applyPrefsToDocument, loadPrefs } from './lib/prefs';
import { initPwa, registerServiceWorker } from './lib/pwa';
import './styles.css';
import './features.css';
import './ui-fixes.css';
import './purpose.css';
import './game-switch.css';

applyPrefsToDocument(loadPrefs());
initPwa();
registerServiceWorker();

function StudioRoot() {
  const [game, setGame] = useState<GameId>(() => activeGame());

  useEffect(() => {
    document.title =
      game === 'lmu'
        ? 'Stintcraft — Le Mans Ultimate Setup Studio'
        : 'Stintcraft — iRacing Setup Studio';
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute(
        'content',
        game === 'lmu'
          ? 'Stintcraft Setup Studio for Le Mans Ultimate — read, edit, compare and export .svm setups with official LMU BoP limits.'
          : 'Stintcraft Setup Studio — shape, solve and compare iRacing setups. Type a problem and get a fix.',
      );
    }
  }, [game]);

  const handleSwitchGame = (next: GameId) => {
    if (next === game) return;
    switchActiveGame(next);
    setGame(next);
  };

  return <App key={game} game={game} onSwitchGame={handleSwitchGame} />;
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <StudioRoot />
  </StrictMode>,
);
