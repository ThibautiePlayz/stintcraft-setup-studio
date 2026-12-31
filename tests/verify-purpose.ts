import { createSampleSetups } from '../src/data/samples';
import { DEFAULT_BRIEF, normalizeBrief } from '../src/lib/brief';
import { analyzePurpose, purposeFitFor, purposeScoreAdjustment } from '../src/lib/purpose';
import { solveIssue } from '../src/lib/solver';
import { updateBrief } from '../src/lib/setupOps';
import type { SavedSetup } from '../src/types';

let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
  if (!ok) failed += 1;
}

const base: SavedSetup = {
  ...createSampleSetups()[0],
  carId: 'dallarap217',
  carName: 'Dallara P217',
  carClass: 'LMP2',
  brief: normalizeBrief(undefined),
  debrief: ['mid_push_slow'],
};

const withPurpose = (purpose: string): SavedSetup => ({
  ...base,
  brief: normalizeBrief({ ...DEFAULT_BRIEF, purpose }),
});

// Purpose is saved in the session brief and survives normalization.
check('purpose: missing purpose defaults to empty', normalizeBrief(undefined).purpose === '');
check('purpose: purpose is trimmed and saved', normalizeBrief({ purpose: '  Enduro wet  ' }).purpose === 'Enduro wet');
check('purpose: long purpose is limited to 80 characters', normalizeBrief({ purpose: 'x'.repeat(120) }).purpose.length === 80);
const savedPurpose = updateBrief(base, normalizeBrief({ ...DEFAULT_BRIEF, purpose: 'Sprint enduro' }));
check('purpose: updateBrief saves the purpose', savedPurpose.brief.purpose === 'Sprint enduro');

// Free-text purpose recognition.
const enduroWet = analyzePurpose('Enduro wet');
check('purpose: enduro wet matches both tags', enduroWet.tags.join(',') === 'enduro,wet', enduroWet.tags.join(','));
const safeHybrid = analyzePurpose('Safe (hybrid for wet and dry race)');
check('purpose: safe hybrid is safe only', safeHybrid.tags.join(',') === 'safe', safeHybrid.tags.join(','));
const aggressiveSprint = analyzePurpose('Aggressive sprint');
check(
  'purpose: aggressive sprint matches both tags',
  aggressiveSprint.tags.slice().sort().join(',') === 'aggressive,sprint',
  aggressiveSprint.tags.join(','),
);
const qualifyingPurpose = analyzePurpose('Qualifying');
check(
  'purpose: qualifying has its own tag and label',
  qualifyingPurpose.tags.join(',') === 'qualifying' && qualifyingPurpose.label === 'Qualifying',
  `${qualifyingPurpose.tags.join(',')} | ${qualifyingPurpose.label}`,
);
const customPurpose = analyzePurpose('Rallycross mud');
check('purpose: unknown text is kept as a custom purpose', !customPurpose.matched && customPurpose.label === 'Rallycross mud');

// Purpose scoring and notes.
check('purpose: wet ranks softer suspension up', purposeScoreAdjustment([{ key: 'arbRear', delta: -1 }], enduroWet) > 0);
check('purpose: wet ranks firmer suspension down', purposeScoreAdjustment([{ key: 'arbRear', delta: 1 }], analyzePurpose('Wet')) < 0);
check('purpose: wet ranks more camber down', purposeScoreAdjustment([{ key: 'camberLF', delta: -0.1 }], analyzePurpose('Wet')) < 0);
check(
  'purpose: wet fit note explains support',
  /^Supports your Wet purpose:/.test(purposeFitFor([{ key: 'arbRear', delta: -1 }], analyzePurpose('Wet'))?.note ?? ''),
);
check(
  'purpose: wet fit note warns on conflict',
  /^Against your Wet purpose:/.test(purposeFitFor([{ key: 'rearWing', delta: -1 }], analyzePurpose('Wet'))?.note ?? ''),
);

// Quick Fix uses the purpose to rank and explain fixes.
const query = 'The car pushes in slow corners.';
const noPurposeSolution = solveIssue(query, withPurpose(''));
const wetSolution = solveIssue(query, withPurpose('Wet'));
const softNoPurpose = noPurposeSolution.plan.recommendations.find((rec) => rec.id === 'mid-front-arb-soft');
const softWet = wetSolution.plan.recommendations.find((rec) => rec.id === 'mid-front-arb-soft');
const camberNoPurpose = noPurposeSolution.plan.recommendations.find((rec) => rec.id === 'mid-front-camber-more');
const camberWet = wetSolution.plan.recommendations.find((rec) => rec.id === 'mid-front-camber-more');
check(
  'purpose: wet boosts a supporting fix and explains it',
  !!softWet &&
    !!softNoPurpose &&
    softWet.score > softNoPurpose.score &&
    softWet.purposeTone === 'supports' &&
    /Wet purpose/.test(softWet.purposeNote ?? ''),
  `${softWet?.score} vs ${softNoPurpose?.score} | ${softWet?.purposeNote}`,
);
check(
  'purpose: wet lowers a conflicting fix and warns',
  !!camberWet &&
    !!camberNoPurpose &&
    camberWet.score < camberNoPurpose.score &&
    camberWet.purposeTone === 'conflicts' &&
    /Against your Wet purpose/.test(camberWet.purposeNote ?? ''),
  `${camberWet?.score} vs ${camberNoPurpose?.score} | ${camberWet?.purposeNote}`,
);
check('purpose: solver keeps the purpose in the result', wetSolution.purpose.label === 'Wet');
check('purpose: solver adds wet-specific advice', wetSolution.tips.some((tip) => tip.title === 'Wet purpose'));

const combinedSolution = solveIssue(query, withPurpose('Enduro wet'));
check('purpose: combined purpose label lists both tags', combinedSolution.purpose.label === 'Enduro + Wet', combinedSolution.purpose.label);
check(
  'purpose: combined purpose adds both advice groups',
  combinedSolution.tips.some((tip) => tip.title === 'Enduro purpose') &&
    combinedSolution.tips.some((tip) => tip.title === 'Wet purpose'),
);

const safeSolution = solveIssue(query, withPurpose('Safe (hybrid for wet and dry race)'));
check('purpose: safe hybrid label is shown', safeSolution.purpose.label === 'Safe hybrid', safeSolution.purpose.label);
check('purpose: safe hybrid adds hybrid advice', safeSolution.tips.some((tip) => tip.title === 'Safe hybrid purpose'));

const qualifyingSolution = solveIssue(query, withPurpose('Qualifying'));
check('purpose: qualifying label is shown', qualifyingSolution.purpose.label === 'Qualifying', qualifyingSolution.purpose.label);
check('purpose: qualifying adds qualifying advice', qualifyingSolution.tips.some((tip) => tip.title === 'Qualifying purpose'));

const unknownPurposeSolution = solveIssue(query, withPurpose('Rallycross mud'));
check('purpose: custom purpose still adds advice', unknownPurposeSolution.tips.some((tip) => tip.title === 'Setup purpose'));

if (failed > 0) {
  console.log(`\n${failed} PURPOSE CHECK(S) FAILED`);
  process.exit(1);
}
console.log('\nALL PURPOSE CHECKS PASSED');
