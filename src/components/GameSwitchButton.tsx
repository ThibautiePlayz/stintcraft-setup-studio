import { ArrowLeftRight } from 'lucide-react';
import type { GameId } from '../lib/game';

export function GameSwitchButton({
  game,
  onSwitch,
}: {
  game: GameId;
  onSwitch: (game: GameId) => void;
}) {
  const target: GameId = game === 'lmu' ? 'iracing' : 'lmu';
  const targetName = target === 'lmu' ? 'Le Mans Ultimate' : 'iRacing';

  return (
    <button
      type="button"
      className="game-switch-btn"
      onClick={() => onSwitch(target)}
      aria-label={`Switch to ${targetName}`}
      title={`Switch to ${targetName}`}
    >
      <ArrowLeftRight size={15} strokeWidth={2.1} />
      <span className="game-switch-copy">
        <small>Switch to</small>
        <strong>{targetName}</strong>
      </span>
    </button>
  );
}
