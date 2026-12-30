import type { SymptomId } from '../types';
import { SYMPTOM_MAP } from './advice';

interface TextRule {
  symptom: SymptomId;
  patterns: RegExp[];
  weight: number;
}

const RULES: TextRule[] = [
  {
    symptom: 'entry_lock',
    weight: 4,
    patterns: [
      /\b(inside|inner|front|lf|rf)\b[^.!?]{0,24}\block/,
      /\block(s|ed|ing)?\b[^.!?]{0,24}\b(brak|turn.?in|entry)/,
      /\bbrak(e|ing)\b[^.!?]{0,20}\block/,
    ],
  },
  {
    symptom: 'brake_instability',
    weight: 4,
    patterns: [
      /\b(unstable|dance|dances|dancing|wiggle|wiggles|nervous|shakes?|snakes?|twitchy)\b[^.!?]{0,24}\bbrak/,
      /\bbrak(e|ing)\b[^.!?]{0,28}\b(unstable|dance|dances|wiggle|wiggles|nervous|shakes?|snakes?|twitchy|rear)/,
      /\brear\b[^.!?]{0,20}\b(dances|steps out|kicks out|slides)\b[^.!?]{0,20}\bbrak/,
    ],
  },
  {
    symptom: 'entry_loose',
    weight: 4,
    patterns: [
      /\b(loose|oversteer|tail|rear|back)\b[^.!?]{0,24}\b(brak|trail|turn.?in|entry)/,
      /\b(steps? out|slides? out|kicks? out|sidesteps?)\b[^.!?]{0,24}\b(brak|trail|turn.?in|entry)/,
      /\b(trail.?brak\w*)\b[^.!?]{0,18}\b(loose|oversteer|rear|slide|step)/,
    ],
  },
  {
    symptom: 'entry_push',
    weight: 4,
    patterns: [
      /\b(won'?t|wont|doesn'?t|does not|can'?t|cannot|refuses? to|will not|fails? to)\b[^.!?]{0,8}\b(turn|steer|bite)\b[^.!?]{0,12}\b(in|entry|brak|corner)?/,
      /\b(push|pushes|pushing|understeer|tight|plow|plough)\b[^.!?]{0,24}\b(turn.?in|entry|brak|trail)/,
      /\b(turn.?in|entry)\b[^.!?]{0,20}\b(push|understeer|tight|plow|plough)/,
    ],
  },
  {
    symptom: 'apex_no_rotation',
    weight: 4,
    patterns: [
      /\b(won'?t|wont|can'?t|cannot|doesn'?t|does not|refuses? to|fails? to)\b[^.!?]{0,8}\brotate\b/,
      /\b(no|not enough|lacks?|stuck|hesitates?|lazy)\b[^.!?]{0,18}\b(rotate|rotation|turning|turn|apex|mid.?corner|middle)/,
      /\b(stuck|hesitates?|lazy|washes? out)\b[^.!?]{0,18}\b(apex|mid.?corner|middle)/,
      /\b(tight|understeer|push|pushing|pushes)\b[^.!?]{0,12}\b(mid.?corner|middle|apex)\b(?!.*\b(fast|high.?speed|sweeper|slow|hairpin)\b)/,
    ],
  },
  {
    symptom: 'mid_push_slow',
    weight: 3,
    patterns: [
      /\b(push|pushes|pushing|understeer|tight|plow|plough)\b[^.!?]{0,26}\b(slow|low.?speed|hairpin|tight corners|slow corners)/,
      /\b(slow|low.?speed|hairpin|slow corners)\b[^.!?]{0,20}\b(push|pushes|pushing|understeer|tight|plow)/,
    ],
  },
  {
    symptom: 'mid_push_fast',
    weight: 3,
    patterns: [
      /\b(push|pushes|pushing|understeer|tight|plow|plough)\b[^.!?]{0,26}\b(fast|high.?speed|sweeper|quick corners?)/,
      /\b(fast|high.?speed|sweeper|quick corners?)\b[^.!?]{0,20}\b(push|pushes|pushing|understeer|tight|plow)/,
    ],
  },
  {
    symptom: 'mid_loose_slow',
    weight: 3,
    patterns: [
      /\b(loose|oversteer|slides?|sliding|tail|rear)\b[^.!?]{0,26}\b(slow|low.?speed|hairpin|slow corners)/,
      /\b(slow|low.?speed|hairpin|slow corners)\b[^.!?]{0,20}\b(loose|oversteer|slides?|sliding|tail|rear)/,
      /\b(loose|oversteer|slides?|sliding)\b[^.!?]{0,12}\b(mid.?corner|middle|apex)\b(?!.*\b(fast|high.?speed|sweeper|slow|hairpin)\b)/,
    ],
  },
  {
    symptom: 'mid_loose_fast',
    weight: 3,
    patterns: [
      /\b(loose|oversteer|slides?|sliding|nervous|tail|rear)\b[^.!?]{0,26}\b(fast|high.?speed|sweeper|quick corners?)/,
      /\b(fast|high.?speed|sweeper|quick corners?)\b[^.!?]{0,20}\b(loose|oversteer|slides?|sliding|nervous|tail|rear)/,
    ],
  },
  {
    symptom: 'exit_wheelspin',
    weight: 4,
    patterns: [
      /\b(wheelspin|wheel spin|spins? up|spinning (the )?(rear|wheels|tyres|tires)|lights? up|spins? the rear|too much power|traction|breaks traction)\b/,
      /\b(spins?|lights? up)\b[^.!?]{0,20}\b(exit|corner|throttle|power)/,
    ],
  },
  {
    symptom: 'exit_snap',
    weight: 4,
    patterns: [
      /\b(snaps?|snapping|snappy|sudden|violently|breaks? away|kicks? (out|sideways)|steps? out|oversteer|loose)\b[^.!?]{0,24}\b(throttle|exit|power|out of)/,
      /\b(throttle|exit|power|out of)\b[^.!?]{0,20}\b(snaps?|snapping|snappy|sudden|breaks? away|kicks?|oversteer|loose)/,
    ],
  },
  {
    symptom: 'exit_push',
    weight: 4,
    patterns: [
      /\b(push|pushes|pushing|understeer|won'?t turn|tight)\b[^.!?]{0,26}\b(throttle|exit|power|out of)/,
      /\b(throttle|exit|power|out of)\b[^.!?]{0,20}\b(push|pushes|pushing|understeer|won'?t turn|tight)/,
    ],
  },
  {
    symptom: 'bottoming_front',
    weight: 4,
    patterns: [
      /\b(front|nose|splitter|chin|understeer tray)\b[^.!?]{0,18}\b(bottom|bottoms|bottoming|scrap|scrapes|drag|drags|hits?|ground|grounding)/,
      /\b(bottom|bottoms|bottoming|scrap|scrapes|drag|drags|hits?)\b[^.!?]{0,12}\b(front|nose|splitter|chin)\b/,
    ],
  },
  {
    symptom: 'bottoming_rear',
    weight: 4,
    patterns: [
      /\b(rear|back|diffuser|undertray)\b[^.!?]{0,18}\b(bottom|bottoms|bottoming|scrap|scrapes|drag|drags|hits?|ground|grounding)/,
      /\b(bottom|bottoms|bottoming|scrap|scrapes|drag|drags|hits?)\b[^.!?]{0,12}\b(rear|back|diffuser)\b/,
    ],
  },
  {
    symptom: 'kerb_harsh',
    weight: 3,
    patterns: [
      /\b(kerbs?|curbs?|bumps?|harsh|crash(es)?|rough|jars?|bounc\w+|launches?|skips?)\b/,
    ],
  },
];

/**
 * Last-resort mapping for plain descriptions such as “the car understeers”.
 * Phase words pick the closest symptom. Bare words use a safe common phase.
 */
function genericSymptom(clause: string): { symptom: SymptomId; phrase: string } | null {
  const phrase = clause.slice(0, 48);
  const fast = /\b(fast|high.?speed|sweeper|sweepers|quick corners?)\b/.test(clause);
  const slow = /\b(slow|low.?speed|hairpin|hairpins|tight corners?|slow corners?)\b/.test(clause);
  const apex = /\b(apex|mid.?corner|midcorner|middle|center|centre)\b/.test(clause);
  const entry = /\b(entry|turn.?in|turning in|brak\w*|trail\w*)\b/.test(clause);
  const exit = /\b(exit|throttle|power|on.?power|out of (the )?corner)\b/.test(clause);

  if (/\b(wheel.?spin\w*|traction|spinning up|spins up|spins the rear|lights up|too much power)\b/.test(clause)) {
    return { symptom: 'exit_wheelspin', phrase };
  }
  if (/\b(lock(s|ed|ing)?|lock.?up)\b/.test(clause)) {
    return { symptom: 'entry_lock', phrase };
  }
  if (/\b(bottom\w*|scrap\w*|hits? (the )?ground|grounding)\b/.test(clause)) {
    return { symptom: /\b(rear|back|diffuser)\b/.test(clause) ? 'bottoming_rear' : 'bottoming_front', phrase };
  }
  if (/\b(kerbs?|curbs?|bumps?|harsh|crash\w*|rough|jars?|bounc\w*|launches?|skips?)\b/.test(clause)) {
    return { symptom: 'kerb_harsh', phrase };
  }
  if (/\b(snaps?|snappy|breaks? away|kicks? out|sidesteps?)\b/.test(clause)) {
    return { symptom: 'exit_snap', phrase };
  }
  if (/\b(understeer\w*|push(es|ing|ed)?|tight|plow\w*)\b/.test(clause)) {
    let symptom: SymptomId = 'entry_push';
    if (exit) symptom = 'exit_push';
    else if (fast) symptom = 'mid_push_fast';
    else if (apex && !entry) symptom = 'apex_no_rotation';
    else if (slow) symptom = 'mid_push_slow';
    else if (entry) symptom = 'entry_push';
    return { symptom, phrase };
  }
  if (/\b(oversteer\w*|loose|tail.?happy|slides?|sliding|sideways)\b/.test(clause)) {
    let symptom: SymptomId = 'mid_loose_slow';
    if (entry) symptom = 'entry_loose';
    else if (exit) symptom = 'exit_snap';
    else if (fast) symptom = 'mid_loose_fast';
    else if (slow) symptom = 'mid_loose_slow';
    return { symptom, phrase };
  }
  if (/\b(dart\w*|nervous|twitchy|unstable|dance|dances|dancing)\b/.test(clause)) {
    if (/\b(brak\w*|braking)\b/.test(clause)) return { symptom: 'brake_instability', phrase };
    return { symptom: fast ? 'mid_loose_fast' : 'mid_loose_slow', phrase };
  }
  if (/\b(spins? out|spin out|spinning out|spun out|spins? around)\b/.test(clause)) {
    return { symptom: 'exit_snap', phrase };
  }
  return null;
}

export interface DebriefTextMatch {
  symptom: SymptomId;
  label: string;
  phrase: string;
  score: number;
}

export interface DebriefTextResult {
  matches: DebriefTextMatch[];
  normalized: string;
  advice: string;
}

export function matchDebriefText(input: string): DebriefTextResult {
  const normalized = input
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return { matches: [], normalized, advice: '' };

  const found = new Map<SymptomId, { score: number; phrase: string }>();
  // Split into clauses so a phrase only matches the part it sits in.
  // "and", "but" and "then" usually join two separate handling notes.
  const clauses = normalized
    .split(/[.!?\n;]+|\b(?:and|but|then)\b/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const clause of clauses.length ? clauses : [normalized]) {
    let clauseMatched = false;
    for (const rule of RULES) {
      let clauseScore = 0;
      let phrase = '';
      for (const pattern of rule.patterns) {
        const hit = clause.match(pattern);
        if (hit) {
          clauseScore = Math.max(clauseScore, rule.weight + (hit[0].length > 12 ? 1 : 0));
          if (!phrase || hit[0].length > phrase.length) phrase = hit[0].trim();
        }
      }
      if (!clauseScore) continue;
      clauseMatched = true;
      const existing = found.get(rule.symptom);
      if (!existing || existing.score < clauseScore) {
        found.set(rule.symptom, { score: clauseScore, phrase });
      }
    }
    if (!clauseMatched) {
      const generic = genericSymptom(clause);
      if (generic) {
        const existing = found.get(generic.symptom);
        if (!existing) found.set(generic.symptom, { score: 2, phrase: generic.phrase });
      }
    }
  }

  // "Tight mid-corner" should not also match entry push caused by "won't turn in".
  if (found.has('apex_no_rotation') && found.has('entry_push')) {
    const clauseHasEntry = /\b(turn.?in|entry|brak|trail)\b/.test(normalized);
    const clauseHasApex = /\b(apex|mid.?corner|middle|rotate|rotation)\b/.test(normalized);
    if (clauseHasApex && !clauseHasEntry) found.delete('entry_push');
  }
  // A "loose under braking" phrase should not also flag exit oversteer.
  if (found.has('entry_loose') && found.has('exit_snap')) {
    const hasExit = /\b(throttle|exit|power|out of|traction)\b/.test(normalized);
    const hasEntry = /\b(brak|trail|turn.?in|entry)\b/.test(normalized);
    if (hasEntry && !hasExit) found.delete('exit_snap');
  }

  const matches: DebriefTextMatch[] = [...found.entries()]
    .map(([symptom, value]) => ({
      symptom,
      label: SYMPTOM_MAP[symptom].label,
      phrase: value.phrase,
      score: value.score,
    }))
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, 4);

  const advice = matches.length
    ? 'I added these to your debrief. The plan shows the first fix to try. Remove a symptom if it does not fit.'
    : 'No clear symptom found. Try words like “push”, “loose”, “snap”, “wheelspin”, “locks” or “bottoming”, and say where it happens: entry, apex, exit or slow/fast corners.';

  return { matches, normalized, advice };
}
