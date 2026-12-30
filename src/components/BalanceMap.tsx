import type { BalanceResult } from '../lib/analysis';

const W = 560;
const H = 360;
const PAD = { left: 52, right: 22, top: 26, bottom: 42 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

function xForSpeed(speed: number): number {
  return PAD.left + (Math.min(100, Math.max(0, speed)) / 100) * PLOT_W;
}

function yForBalance(value: number): number {
  const clamped = Math.min(100, Math.max(-100, value));
  return PAD.top + ((100 - clamped) / 200) * PLOT_H;
}

function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return '0';
}

export function BalanceMap({
  result,
  title = 'Balance map',
}: {
  result: BalanceResult;
  title?: string;
}) {
  const yZero = yForBalance(0);
  const yHigh = yForBalance(50);
  const yLow = yForBalance(-50);
  const xMid = xForSpeed(50);
  const points = result.phases.map((phase) => ({
    ...phase,
    x: xForSpeed(phase.speed),
    y: yForBalance(phase.value),
  }));

  return (
    <div className="balance-map">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${result.headline}`}>
        {/* zone backgrounds */}
        <rect x={PAD.left} y={PAD.top} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(230, 74, 36, 0.045)" />
        <rect x={PAD.left + PLOT_W / 2} y={PAD.top} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(230, 74, 36, 0.075)" />
        <rect x={PAD.left} y={PAD.top + PLOT_H / 2} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(37, 99, 235, 0.055)" />
        <rect x={PAD.left + PLOT_W / 2} y={PAD.top + PLOT_H / 2} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(37, 99, 235, 0.09)" />

        {/* grid */}
        {[yHigh, yZero, yLow].map((y) => (
          <line
            key={`h-${y}`}
            x1={PAD.left}
            y1={y}
            x2={W - PAD.right}
            y2={y}
            stroke="var(--line)"
            strokeWidth={y === yZero ? 1.4 : 1}
            strokeDasharray={y === yZero ? undefined : '3 5'}
          />
        ))}
        <line x1={xMid} y1={PAD.top} x2={xMid} y2={H - PAD.bottom} stroke="var(--line)" strokeDasharray="3 5" />
        <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={H - PAD.bottom} stroke="var(--line)" />
        <line x1={PAD.left} y1={H - PAD.bottom} x2={W - PAD.right} y2={H - PAD.bottom} stroke="var(--line)" />

        {/* axis ticks */}
        <text x={PAD.left - 10} y={yHigh + 4} textAnchor="end" className="map-tick">
          +50
        </text>
        <text x={PAD.left - 10} y={yZero + 4} textAnchor="end" className="map-tick">
          0
        </text>
        <text x={PAD.left - 10} y={yLow + 4} textAnchor="end" className="map-tick">
          −50
        </text>
        <text x={PAD.left} y={H - 16} textAnchor="start" className="map-axis-label">
          Low speed
        </text>
        <text x={W - PAD.right} y={H - 16} textAnchor="end" className="map-axis-label">
          High speed
        </text>
        <text x={W - PAD.right} y={15} textAnchor="end" className="map-axis-label">
          Oversteer ↑
        </text>
        <text x={W - PAD.right} y={H - PAD.bottom - 10} textAnchor="end" className="map-zone map-zone-over">
          LOOSE AT SPEED
        </text>
        <text x={W - PAD.right} y={H - PAD.bottom + 16} textAnchor="end" className="map-zone map-zone-under">
          PUSH AT SPEED
        </text>

        {/* points and labels */}
        {points.map((point) => {
          const toneClass =
            point.tone === 'understeer' ? 'map-point-under' : point.tone === 'oversteer' ? 'map-point-over' : 'map-point-balanced';
          const placeBelow = point.y < PAD.top + 36;
          const labelY = placeBelow ? point.y + 27 : point.y - 16;
          return (
            <g key={point.key}>
              <line x1={point.x} y1={yZero} x2={point.x} y2={point.y} stroke="var(--line-strong)" strokeDasharray="2 4" />
              <circle cx={point.x} cy={point.y} r={16} className={`map-halo ${toneClass}`} />
              <circle cx={point.x} cy={point.y} r={7.5} className={`map-point ${toneClass}`} />
              <circle cx={point.x} cy={point.y} r={2.6} fill="var(--surface)" />
              <text x={point.x} y={labelY} textAnchor="middle" className="map-point-label">
                {point.short} <tspan className="map-point-value">{signed(point.value)}</tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
