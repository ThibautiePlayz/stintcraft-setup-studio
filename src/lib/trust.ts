import { PARAM_KEYS, type ParamKey, type SavedSetup } from '../types';
import { getEffectiveLimits, normalizeBrief } from './brief';
import { seasonLimitsFor } from './seasonLimits';
import { getParamDiffs, type BalanceResult } from './analysis';
import { describeConditions, summarizeConditionDelta } from './conditions';
import { PARAM_META, formatParamValue, getParamLimits } from './params';
import { GAME_TEXT, isLmu } from './game';

export type CheckSeverity = 'pass' | 'warn' | 'error';

export interface PreflightCheck {
  id: string;
  severity: CheckSeverity;
  title: string;
  detail: string;
}

function formatDelta(key: ParamKey, delta: number): string {
  const meta = PARAM_META[key];
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
  const value = Math.abs(delta).toFixed(meta.precision);
  return meta.unit === '%' ? `${sign}${value}%` : `${sign}${value} ${meta.unit}`;
}

export function getPreflightChecks(setup: SavedSetup): PreflightCheck[] {
  const checks: PreflightCheck[] = [];
  const p = setup.params;
  const r = setup.reference.params;

  // Data needed for a setup file rebuild.
  const hasFileData = isLmu() ? Boolean(setup.svmMeta) : Boolean(setup.stoMeta);
  const ext = GAME_TEXT.setupExt;
  const extUpper = GAME_TEXT.setupExtUpper;
  if (!hasFileData || !setup.rawFields.length) {
    checks.push({
      id: 'file-data',
      severity: 'error',
      title: `No ${ext} file data`,
      detail: `This setup has no raw ${extUpper} fields. It can only be exported as a Stintcraft backup or CSV sheet.
`,
    });
  } else {
    checks.push({
      id: 'file-data',
      severity: 'pass',
      title: `${extUpper} data present`,
      detail: `${setup.rawFields.length} raw fields can be rebuilt into a ${GAME_TEXT.simName} setup file.`,
    });
  }

  // Mapped control limits.
  const outOfRange: string[] = [];
  for (const key of PARAM_KEYS) {
    const value = p[key];
    if (value === null) continue;
    const limits = getParamLimits(key, r[key]);
    if (value < limits.min - 1e-6 || value > limits.max + 1e-6) {
      outOfRange.push(
        `${PARAM_META[key].short} is ${formatParamValue(key, value)} ${PARAM_META[key].unit} (allowed ${limits.min}–${limits.max})`,
      );
    }
  }
  if (outOfRange.length) {
    checks.push({
      id: 'limits',
      severity: 'error',
      title: `${outOfRange.length} value${outOfRange.length === 1 ? '' : 's'} outside the control limits`,
      detail: `${outOfRange.join('; ')}. Fix the value in Setup Lab before export.`,
    });
  } else {
    checks.push({
      id: 'limits',
      severity: 'pass',
      title: 'Controls inside Stintcraft limits',
      detail: 'Every mapped value sits inside the range used by the sliders and advice rules.',
    });
  }

  // Built-in current-season limits and the season/BOP limits from the session brief.
  const brief = normalizeBrief(setup.brief);
  const season = seasonLimitsFor(setup);
  const briefBreaches: string[] = [];
  const limitKeys = new Set<ParamKey>(Object.keys(brief.limits) as ParamKey[]);
  for (const key of PARAM_KEYS) {
    const value = p[key];
    if (value === null) continue;
    const garage = getParamLimits(key, r[key]);
    const effective = getEffectiveLimits(key, r[key], brief, setup);
    const hasMin = effective.min > garage.min + 1e-6;
    const hasMax = effective.max < garage.max - 1e-6;
    if (hasMin || hasMax) limitKeys.add(key);
    const meta = PARAM_META[key];
    if (hasMin && value < effective.min - 1e-6) {
      briefBreaches.push(
        `${meta.short} is ${formatParamValue(key, value)} ${meta.unit} (season/BOP minimum ${formatParamValue(key, effective.min)} ${meta.unit})`,
      );
    } else if (hasMax && value > effective.max + 1e-6) {
      briefBreaches.push(
        `${meta.short} is ${formatParamValue(key, value)} ${meta.unit} (season/BOP maximum ${formatParamValue(key, effective.max)} ${meta.unit})`,
      );
    }
  }
  if (briefBreaches.length) {
    checks.push({
      id: 'bop-limits',
      severity: 'error',
      title: `${briefBreaches.length} value${briefBreaches.length === 1 ? '' : 's'} outside the season/BOP limits`,
      detail: `${briefBreaches.join('; ')}. Change the value in Setup Lab or raise the limit in the session brief.`,
    });
  } else if (limitKeys.size > 0) {
    checks.push({
      id: 'bop-limits',
      severity: 'pass',
      title: 'Values inside season/BOP limits',
      detail: `${limitKeys.size} season/BOP limit${limitKeys.size === 1 ? '' : 's'} active${season ? ` (${season.season} ${season.carClass} built-in limits and your brief)` : ' in the session brief'}. Quick Fix and Setup Lab stay inside them.`,
    });
  }

  // Ride height and rake.
  if (p.rideHeightFront !== null && r.rideHeightFront !== null) {
    const delta = p.rideHeightFront - r.rideHeightFront;
    if (delta <= -4) {
      checks.push({
        id: 'front-rh',
        severity: 'warn',
        title: 'Front ride height is much lower than baseline',
        detail: `Front ride height is ${formatDelta('rideHeightFront', delta)} vs ${setup.reference.label}. Check splitter clearance over crests and kerbs in the ${GAME_TEXT.garageName}.`,
      });
    }
  }
  if (p.rideHeightRear !== null && r.rideHeightRear !== null) {
    const delta = p.rideHeightRear - r.rideHeightRear;
    if (delta <= -5) {
      checks.push({
        id: 'rear-rh',
        severity: 'warn',
        title: 'Rear ride height is much lower than baseline',
        detail: `Rear ride height is ${formatDelta('rideHeightRear', delta)} vs baseline. Watch for bottoming under compression and a shift in aero balance.`,
      });
    }
  }
  if (
    p.rideHeightFront !== null &&
    p.rideHeightRear !== null &&
    r.rideHeightFront !== null &&
    r.rideHeightRear !== null
  ) {
    const rakeDelta = p.rideHeightRear - p.rideHeightFront - (r.rideHeightRear - r.rideHeightFront);
    if (Math.abs(rakeDelta) >= 3) {
      checks.push({
        id: 'rake',
        severity: 'warn',
        title: `Rake changed by ${rakeDelta > 0 ? '+' : '−'}${Math.abs(rakeDelta).toFixed(1)} mm`,
        detail: `Ride height changes alter aero balance at speed. Confirm the real ride heights and rake in the ${GAME_TEXT.garageName}.`,
      });
    }
  }

  // Cold pressure spread and extremes.
  const pressures = [p.tirePsiLF, p.tirePsiRF, p.tirePsiLR, p.tirePsiRR];
  if (pressures.every((value) => value !== null)) {
    const front = ((p.tirePsiLF as number) + (p.tirePsiRF as number)) / 2;
    const rear = ((p.tirePsiLR as number) + (p.tirePsiRR as number)) / 2;
    const split = front - rear;
    const splitLimit = isLmu() ? 8 : 1.5;
    const pressureUnit = isLmu() ? 'kPa' : 'psi';
    if (Math.abs(split) > splitLimit) {
      checks.push({
        id: 'pressure-split',
        severity: 'warn',
        title: `Front-to-rear cold pressure split is ${Math.abs(split).toFixed(isLmu() ? 0 : 1)} ${pressureUnit}`,
        detail: front > rear
          ? 'Fronts are much higher than rears. Expect slow turn-in and mid-corner push.'
          : 'Rears are much higher than fronts. Expect a loose rear, especially as tyres heat up.',
      });
    }
    const low = Math.min(...(pressures as number[]));
    const high = Math.max(...(pressures as number[]));
    if (isLmu() ? low < 110 || high > 190 : low < 18 || high > 34) {
      checks.push({
        id: 'pressure-extreme',
        severity: 'warn',
        title: 'Cold pressure is close to the edge of the normal window',
        detail: `Current cold pressures run from ${low.toFixed(isLmu() ? 0 : 1)} to ${high.toFixed(isLmu() ? 0 : 1)} ${pressureUnit}. Confirm this is safe for the car and tyre.`,
      });
    }
  }

  // Brake bias far from baseline.
  if (p.brakeBias !== null && r.brakeBias !== null) {
    const delta = p.brakeBias - r.brakeBias;
    if (Math.abs(delta) >= 3) {
      checks.push({
        id: 'brake-bias',
        severity: 'warn',
        title: `Brake bias is ${formatDelta('brakeBias', delta)} from baseline`,
        detail: delta < 0
          ? 'A large rearward move can cause rear lockups or an unstable rear under trail braking.'
          : 'A large forward move can make the inside front lock and add entry understeer.',
      });
    }
  }

  // Rear toe toward toe-out (iRacing toe values are in degrees).
  if (!isLmu() && p.toeRear !== null && r.toeRear !== null) {
    const delta = p.toeRear - r.toeRear;
    if (p.toeRear < -0.08 || delta <= -0.12) {
      checks.push({
        id: 'rear-toe',
        severity: 'warn',
        title: 'Rear toe has moved toward toe-out',
        detail: `Rear toe is ${formatParamValue('toeRear', p.toeRear)}° (${formatDelta('toeRear', delta)} vs baseline). The rear may feel less planted under braking and over bumps.`,
      });
    }
  }

  // Very low fuel (iRacing fuel is saved in kg; LMU uses a setting index).
  if (!isLmu() && p.fuelKg !== null && p.fuelKg < 3) {
    checks.push({
      id: 'fuel',
      severity: 'warn',
      title: 'Very low fuel load',
      detail: 'At under 3 kg the car may not have enough fuel for a full lap, and the balance estimate assumes a normal load.',
    });
  }

  return checks;
}

export function preflightSummary(checks: PreflightCheck[]): {
  errors: number;
  warnings: number;
  passed: number;
  hasIssues: boolean;
  blocking: boolean;
} {
  const errors = checks.filter((check) => check.severity === 'error').length;
  const warnings = checks.filter((check) => check.severity === 'warn').length;
  const passed = checks.filter((check) => check.severity === 'pass').length;
  return { errors, warnings, passed, hasIssues: errors + warnings > 0, blocking: errors > 0 };
}

function formatSignedBias(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (rounded > 0) return `+${rounded.toFixed(1)}`;
  if (rounded < 0) return `−${Math.abs(rounded).toFixed(1)}`;
  return '0.0';
}

export interface ForecastExplanation {
  drivers: BalanceResult['drivers'];
  changedDrivers: { key: ParamKey; label: string; deltaText: string; effect: number }[];
  assumptions: string[];
  conditionsLabel: string;
  conditionsNote: string;
  conditionDelta: number;
}

export function explainForecast(setup: SavedSetup, balance: BalanceResult): ForecastExplanation {
  const diffs = getParamDiffs(setup.params, setup.reference.params);
  const changedDrivers = diffs.slice(0, 6).map((diff) => ({
    key: diff.key,
    label: diff.short,
    deltaText: diff.deltaText,
    effect: diff.effect,
  }));
  const assumptions = [
    `Compares ${setup.name} with ${setup.reference.label}: ${balance.mappedCount} of ${balance.totalCount} controls are mapped.`,
    balance.conditionEffect.applied
      ? `Conditions are included: ${describeConditions(setup.conditions)}.`
      : 'Conditions sit at the baseline: dry track, medium rubber, 28°C, fresh tyres.',
    'The forecast is a static estimate of balance from setup values. It does not measure grip, aero load or driver input.',
    setup.forecastTuning && setup.forecastTuning.checks > 0
      ? `Telemetry checks tuned the phase bias (${setup.forecastTuning.checks} saved check${setup.forecastTuning.checks === 1 ? '' : 's'}). Entry ${formatSignedBias(setup.forecastTuning.phaseBias.entry)}, mid slow ${formatSignedBias(setup.forecastTuning.phaseBias.midLow)}, mid fast ${formatSignedBias(setup.forecastTuning.phaseBias.midHigh)}, exit ${formatSignedBias(setup.forecastTuning.phaseBias.exit)}.`
      : setup.telemetry
        ? `Telemetry from ${setup.telemetry.fileName} is used on the Weekend page to check this forecast. Save a check there to tune phase bias.`
        : 'No telemetry is linked to this setup yet. Measured data shows up on the Weekend page after import.',
  ];
  return {
    drivers: balance.drivers,
    changedDrivers,
    assumptions,
    conditionsLabel: balance.conditionEffect.label,
    conditionsNote: summarizeConditionDelta(balance.conditionEffect),
    conditionDelta: balance.conditionEffect.overallDelta,
  };
}
