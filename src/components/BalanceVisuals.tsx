import type { BalanceResult, Confidence, PhaseSummary } from '../lib/analysis';

type Variant = 'dark' | 'light';

const TONE_COLORS: Record<Variant, Record<'understeer' | 'balanced' | 'oversteer', string>> = {
  dark: { understeer: '#6ea8ff', balanced: '#d8ff3e', oversteer: '#ff7a45' },
  light: { understeer: '#2563eb', balanced: '#4e8a2a', oversteer: '#e64a24' },
};

const CX = 240;
const CY = 214;
const R = 164;

function polar(angle: number, radius: number): { x: number; y: number } {
  const rad = (angle * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY - radius * Math.sin(rad) };
}

function arcPath(a1: number, a2: number, radius: number): string {
  const start = polar(a1, radius);
  const end = polar(a2, radius);
  // Angles decrease from left (180°) to right (0°) across the top of the gauge.
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function signedInteger(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '0';
  return rounded > 0 ? `+${rounded}` : `−${Math.abs(rounded)}`;
}

function clampValue(value: number): number {
  return Math.min(100, Math.max(-100, value));
}

export function BalanceGauge({
  result,
  variant = 'dark',
  size = 'md',
  showIndex = true,
}: {
  result: BalanceResult;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  showIndex?: boolean;
}) {
  const colors = TONE_COLORS[variant];
  const value = clampValue(result.overall);
  const toneColor =
    result.tone === 'understeer'
      ? colors.understeer
      : result.tone === 'oversteer'
        ? colors.oversteer
        : colors.balanced;
  const word = result.label.toUpperCase();
  const ticks = Array.from({ length: 21 }, (_, i) => {
    const angle = 180 - i * 9;
    const major = i % 5 === 0;
    const outer = polar(angle, R + 19);
    const inner = polar(angle, R + (major ? 11 : 14));
    return { angle, major, outer, inner };
  });

  return (
    <div className={`gauge gauge-${variant} gauge-${size}`}>
      <svg viewBox="0 0 480 288" role="img" aria-label={`Balance forecast: ${result.label}. Index ${result.overall}.`}>
        {/* subtle inner ring */}
        <path d={arcPath(180, 0, R - 14)} fill="none" stroke={variant === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(19,22,19,0.06)'} strokeWidth="1" />
        {ticks.map((tick) => (
          <line
            key={tick.angle}
            x1={tick.outer.x}
            y1={tick.outer.y}
            x2={tick.inner.x}
            y2={tick.inner.y}
            stroke={variant === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(19,22,19,0.22)'}
            strokeWidth={tick.major ? 1.6 : 1}
            strokeLinecap="round"
          />
        ))}
        <path d={arcPath(180, 108, R)} fill="none" stroke={colors.understeer} strokeWidth="8" strokeLinecap="round" />
        <path d={arcPath(108, 72, R)} fill="none" stroke={colors.balanced} strokeWidth="8" strokeLinecap="round" opacity="0.92" />
        <path d={arcPath(72, 0, R)} fill="none" stroke={colors.oversteer} strokeWidth="8" strokeLinecap="round" />

        {/* Moving marker, based at top center and rotated around the gauge centre. */}
        <g
          style={{
            transform: `rotate(${value * 0.9}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transformBox: 'view-box',
            transition: 'transform 700ms cubic-bezier(0.2, 0.85, 0.25, 1)',
          }}
        >
          <circle cx={CX} cy={CY - R} r={19} fill={toneColor} opacity="0.16" />
          <line x1={CX} y1={CY - R + 14} x2={CX} y2={CY - R + 29} stroke={toneColor} strokeWidth="3" strokeLinecap="round" />
          <circle cx={CX} cy={CY - R} r={10} fill={toneColor} />
          <circle cx={CX} cy={CY - R} r={3.6} fill={variant === 'dark' ? '#141814' : '#fbfaf7'} />
        </g>

        <text x={CX} y={148} textAnchor="middle" className="gauge-word" style={{ fontSize: word.length > 13 ? 35 : word.length > 10 ? 40 : 46 }}>
          {word}
        </text>
        {showIndex && (
          <text x={CX} y={177} textAnchor="middle" className="gauge-index">
            INDEX {signedInteger(result.overall)}
          </text>
        )}
        <text x={22} y={270} textAnchor="start" className="gauge-end-label">
          Understeer
        </text>
        <text x={CX} y={270} textAnchor="middle" className="gauge-end-label">
          Neutral
        </text>
        <text x={458} y={270} textAnchor="end" className="gauge-end-label">
          Oversteer
        </text>
      </svg>
    </div>
  );
}

export function PhaseStrip({
  phases,
  variant = 'dark',
  compact = false,
}: {
  phases: PhaseSummary[];
  variant?: Variant;
  compact?: boolean;
}) {
  return (
    <div className={`phase-strip phase-strip-${variant} ${compact ? 'phase-strip-compact' : ''}`}>
      {phases.map((phase) => {
        const left = ((clampValue(phase.value) + 100) / 200) * 100;
        return (
          <div className="phase-item" key={phase.key}>
            <div className="phase-top">
              <span className="phase-label" title={phase.label}>
                {phase.short}
              </span>
              <span className={`phase-value tone-text-${phase.tone}`}>{signedInteger(phase.value)}</span>
            </div>
            <div className="phase-track" aria-hidden="true">
              <span className="phase-mid" />
              <span className={`phase-dot phase-dot-${phase.tone}`} style={{ left: `${left}%` }} />
            </div>
            <div className="phase-word">{phase.word}</div>
          </div>
        );
      })}
    </div>
  );
}

export function ConfidencePill({
  confidence,
  subtle = false,
}: {
  confidence: Confidence;
  subtle?: boolean;
}) {
  return (
    <span className={`pill conf-pill conf-${confidence.toLowerCase()} ${subtle ? 'pill-subtle' : ''}`} title={`Model confidence: ${confidence}`}>
      <span className="conf-dot" />
      {confidence} confidence
    </span>
  );
}

export function ToneIcon({ tone }: { tone: 'info' | 'good' | 'warn' }) {
  return <span className={`tone-icon tone-icon-${tone}`} aria-hidden="true" />;
}
