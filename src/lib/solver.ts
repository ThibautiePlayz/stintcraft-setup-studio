import { isKnownTrack } from '../data/cars';
import { SYMPTOM_MAP, buildPlan, type PlanResult, type Recommendation } from './advice';
import { activeBriefLimits, activeSeasonLimits, briefLimitChipText, normalizeBrief, resolveDownforce } from './brief';
import { matchDebriefText, type DebriefTextMatch } from './nlp';
import {
  analyzePurpose,
  purposeFitFor,
  purposeScoreAdjustment,
  type PurposeProfile,
} from './purpose';
import type { AdviceFeedbackEntry, SavedSetup, SymptomId } from '../types';

export interface SolverTip {
  title: string;
  detail: string;
}

export type SolverRecommendation = Recommendation & {
  purposeNote: string | null;
  purposeTone: 'supports' | 'conflicts' | null;
};

export interface SolverPlan extends Omit<PlanResult, 'recommendations'> {
  recommendations: SolverRecommendation[];
}

export interface IssueSolution {
  query: string;
  matches: DebriefTextMatch[];
  symptoms: SymptomId[];
  heardLabels: string[];
  plan: SolverPlan;
  tips: SolverTip[];
  summary: string;
  purpose: PurposeProfile;
}

/**
 * Extra advice for issues that are not a single handling symptom.
 * The setup solver still runs first; these tips sit beside it.
 */
function buildTips(query: string, setup: SavedSetup, purpose: PurposeProfile): SolverTip[] {
  const text = query.toLowerCase();
  const brief = normalizeBrief(setup.brief);
  const tips: SolverTip[] = purpose.tips.map((tip) => ({ ...tip }));

  if (!isKnownTrack(setup.track)) {
    tips.push({
      title: 'Track not recognized',
      detail: `Stintcraft does not know “${setup.track || 'this track'}”. Open Details and pick a track from the list so the downforce need and other general settings update.`,
    });
  }

  if (/\b(overheat\w*|too hot|hot (tyres?|tires?)|tyre temps?|tire temps?|graining|blister\w*|wear\w*|tearing|pressure|pressures)\b/.test(text)) {
    tips.push({
      title: 'Tyre temperatures and pressures',
      detail:
        'Open Race Engineer and fill in the tyre readings. A hot inner edge points to too much camber; a hot middle points to pressure that is too high. Move cold pressures 0.2 psi at a time and check again after 3–5 laps.',
    });
  }
  const activeLimits = [...activeSeasonLimits(setup), ...activeBriefLimits(brief)];
  if (activeLimits.length && /\b(psi|pressure|pressures|camber|wing|ride height|bop|limit|limits|allowed|legal|minimum|maximum|min|max|tyres?|tires?|overheat\w*|wear\w*)\b/.test(text)) {
    tips.push({
      title: 'Season/BOP limits',
      detail: `Your active limits keep advice inside these values: ${activeLimits.map((item) => briefLimitChipText(item)).join('; ')}.`,
    });
  }
  const downforce = resolveDownforce(brief, setup.track);
  if (/\b(straight|straights|top.?speed|drag|downforce|wing|understeer\w*|push(es|ing)?|oversteer\w*|loose)\b/.test(text)) {
    tips.push({
      title: 'Track and downforce',
      detail: `At ${setup.track || 'this track'} the brief says ${downforce.label.toLowerCase()} downforce${downforce.source === 'auto' ? ' (from the track name)' : ''}. Set the rear wing and ride heights for that trim before you fine-tune the balance.`,
    });
  }
  if (brief.weatherNote) {
    const note = brief.weatherNote;
    const sentence = /[.!?]$/.test(note) ? note : `${note}.`;
    tips.push({
      title: 'Track and weather note',
      detail: `${sentence} Conditions on Weekend (${setup.conditions.trackState}, ${Math.round(setup.conditions.trackTempC)}°C track) also shift the balance forecast.`,
    });
  }
  if (/\b(fuel|gas|economy|save fuel|mpg)\b/.test(text)) {
    tips.push({
      title: 'Fuel load',
      detail:
        `Fuel load is in Setup Lab${setup.params.fuelKg !== null ? ` (now ${setup.params.fuelKg} kg)` : ''}. Less fuel helps acceleration and rotation. More fuel can calm the rear on exit.`,
    });
  }
  if (/\b(straight|straights|top.?speed|drag|slipstream|draft|slow on the straight|acceleration)\b/.test(text)) {
    tips.push({
      title: 'Straight-line speed',
      detail:
        'Reduce the rear wing by 1 setting in Setup Lab, then check top speed on Weekend. Check ride heights too: a car that bottoms out loses speed even with low wing.',
    });
  }
  if (/\b(brak\w*)\b/.test(text)) {
    tips.push({
      title: 'Brake balance',
      detail:
        'Move brake bias 0.5% toward the axle that locks first. Move it rearward if the fronts lock. Move it forward if the rear steps out under braking.',
    });
  }
  if (/\b(gear|gears|gearing|shift|downshift|upshift)\b/.test(text)) {
    tips.push({
      title: 'Gearing',
      detail:
        'Gear ratios are not mapped controls yet. Open Setup Lab → Raw .sto fields to edit them, then save the setup.',
    });
  }
  if (/\b(rain|wet|damp|cold track|hot track|track temp\w*|weather|conditions?)\b/.test(text)) {
    tips.push({
      title: 'Track conditions',
      detail:
        'Set track state, temperature, rubber and tyre age in Weekend → Conditions. The forecast and Quick Fix use those conditions.',
    });
  }
  if (/\b(lap time|pace|slow|not fast|qualifying|no grip|lost time|find time)\b/.test(text)) {
    tips.push({
      title: 'Find lap time',
      detail:
        'Change one thing, run 3–5 laps, and save a run on Weekend. Compare the lap time and the balance before you make the next change.',
    });
  }
  return tips;
}

export function solveIssue(
  query: string,
  setup: SavedSetup,
  feedback: AdviceFeedbackEntry[] = [],
): IssueSolution {
  const cleanQuery = query.trim();
  const purpose = analyzePurpose(normalizeBrief(setup.brief).purpose);
  if (!cleanQuery) {
    return {
      query: '',
      matches: [],
      symptoms: [],
      heardLabels: [],
      plan: { recommendations: [], conflicts: [], hiddenByApplication: 0, blockedByLimit: 0 },
      tips: [],
      summary: '',
      purpose,
    };
  }

  const textResult = matchDebriefText(cleanQuery);
  const matches = textResult.matches;
  const symptoms = [...new Set(matches.map((match) => match.symptom))];
  const basePlan = buildPlan(setup, symptoms, feedback);
  const plan: SolverPlan = {
    ...basePlan,
    recommendations: basePlan.recommendations
      .map((rec): SolverRecommendation => {
        const adjustment = purposeScoreAdjustment(rec.changeDetails, purpose);
        const fit = purposeFitFor(rec.changeDetails, purpose);
        return {
          ...rec,
          score: rec.score + adjustment,
          purposeNote: fit?.note ?? null,
          purposeTone: fit?.tone ?? null,
        };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.title.localeCompare(b.title);
      }),
  };
  const tips = buildTips(cleanQuery, setup, purpose);
  const heardLabels = symptoms.map((symptom) => SYMPTOM_MAP[symptom].label);

  let summary: string;
  if (!symptoms.length) {
    summary = tips.length
      ? 'I found general advice for that issue, but no clear handling symptom. Add what the car does and where: push, loose, locks, wheelspin, bottoming or harsh kerbs.'
      : 'I need a little more detail. Try “pushes on entry”, “snaps on exit”, “fronts lock under braking” or “spins the rear on throttle”.';
  } else if (plan.conflicts.length) {
    summary = 'Your issue asks for two opposite changes. Fix the first problem, run 3–5 laps, then re-test and update the issue.';
  } else if (plan.recommendations.length) {
    summary = `I heard ${heardLabels.join(' + ')}. Start with the first fix below, then run 3–5 laps and test again.`;
  } else if (plan.hiddenByApplication > 0) {
    summary = 'The matching fixes are already on this setup. Run 3–5 laps and test again.';
  } else if (plan.blockedByLimit > 0) {
    const limits = [...activeSeasonLimits(setup), ...activeBriefLimits(setup.brief)];
    summary = limits.length
      ? `The matching fixes would go outside your season/BOP limits (${limits.map((item) => briefLimitChipText(item)).join('; ')}). Raise a limit in the session brief or change the value by hand in Setup Lab.`
      : 'The matching fixes would go outside your season/BOP limits. Raise a limit in the session brief or change the value by hand in Setup Lab.';
  } else {
    summary =
      'No automatic change is available. The needed controls may be missing or already at their limit. Reset to baseline or adjust them by hand in Setup Lab.';
  }

  return { query: cleanQuery, matches, symptoms, heardLabels, plan, tips, summary, purpose };
}
