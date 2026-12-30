import { CAR_CATALOG, TRACKS } from '../src/data/cars';
import { createSampleSetups } from '../src/data/samples';
import { applyRecommendation, buildPlan } from '../src/lib/advice';
import { importSetupFolder, normalizeTrackName, setupFingerprint } from '../src/lib/batchImport';
import { encodeSto } from '../src/lib/sto';
import {
  DEFAULT_BRIEF,
  activeBriefLimits,
  getEffectiveLimits,
  inferDownforce,
  normalizeBrief,
  resolveDownforce,
} from '../src/lib/brief';
import { getParamLimits } from '../src/lib/params';
import {
  buildJsonExport,
  buildCsvExport,
  clampSetupToLimits,
  createBlankSetup,
  normalizeSetupRecord,
  resetParam,
  resetSetupToBaseline,
  setParam,
  updateBrief,
  updateRawField,
} from '../src/lib/setupOps';
import { CURRENT_SEASON, isGt3Car, seasonLimitsFor } from '../src/lib/seasonLimits';
import { bestFolderMatch, normalizeFolderName, scoreFolderName } from '../src/lib/iracingFolder';
import { solveIssue } from '../src/lib/solver';
import { getPreflightChecks } from '../src/lib/trust';
import { buildGaragePacket, parseGaragePacket } from '../src/lib/packet';
import type { ParamLimit, ParamKey, SavedSetup, SymptomId } from '../src/types';

let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
  if (!ok) failed += 1;
}

const sample = createSampleSetups()[0];
const base: SavedSetup = { ...sample, brief: normalizeBrief(undefined) };

function withSetup(
  params: Partial<Record<ParamKey, number>>,
  debrief: SymptomId[],
  limits: Partial<Record<ParamKey, ParamLimit>>,
): SavedSetup {
  return {
    ...base,
    params: { ...base.params, ...params },
    debrief,
    brief: normalizeBrief({ ...DEFAULT_BRIEF, limits }),
  };
}

const psiLimits = {
  tirePsiLF: { min: 23, max: null },
  tirePsiRF: { min: 23, max: null },
};
const pressureRec = (setup: SavedSetup) => {
  const plan = buildPlan(setup, setup.debrief, []);
  return {
    plan,
    rec: plan.recommendations.find((r) => r.changeDetails.some((d) => d.key.startsWith('tirePsi'))),
  };
};

// 1. Brief defaults and normalization.
check('brief: samples have a default brief', !!sample.brief && sample.brief.downforce === 'auto');
check('brief: normalize empty gives defaults', JSON.stringify(normalizeBrief(undefined)) === JSON.stringify(DEFAULT_BRIEF));
const noisy = normalizeBrief({
  season: ' 2026 S1 ',
  bopNote: 'x'.repeat(400),
  downforce: 'moon',
  limits: {
    tirePsiLF: { min: '23', max: 'invalid' },
    tirePsiRF: { min: 26, max: 24 },
    arbFront: { min: null, max: null },
    nonsense: { min: 1, max: 2 },
  },
} as unknown);
check('brief: season trimmed', noisy.season === '2026 S1');
check('brief: long note trimmed', noisy.bopNote.length === 240);
check('brief: bad downforce falls back to auto', noisy.downforce === 'auto');
check('brief: bad limit side dropped', noisy.limits.tirePsiLF?.min === 23 && noisy.limits.tirePsiLF?.max === null);
check('brief: swapped min/max fixed', noisy.limits.tirePsiRF?.min === 24 && noisy.limits.tirePsiRF?.max === 26);
check('brief: empty and unknown limits dropped', !noisy.limits.arbFront && Object.keys(noisy.limits).length === 2);

// 2. Effective limits and track downforce.
const garagePsi = getParamLimits('tirePsiLF', base.reference.params.tirePsiLF);
const eff = getEffectiveLimits('tirePsiLF', base.reference.params.tirePsiLF, normalizeBrief({ limits: psiLimits }));
check('limits: brief min narrows the garage range', eff.min === 23 && eff.max === garagePsi.max, JSON.stringify(eff));
const effNoBrief = getEffectiveLimits('tirePsiLF', base.reference.params.tirePsiLF, undefined);
check('limits: no brief keeps garage range', effNoBrief.min === garagePsi.min && effNoBrief.max === garagePsi.max);
check('downforce: Spa is medium', inferDownforce('Spa-Francorchamps').level === 'medium');
check('downforce: Monza is medium', inferDownforce('Autodromo Nazionale Monza').level === 'medium');
check('downforce: Silverstone is high', inferDownforce('Silverstone Circuit').level === 'high');
check('downforce: Daytona is low', inferDownforce('Daytona International Speedway').level === 'low');
check('downforce: unknown track starts high', inferDownforce('My Test Track').level === 'high');
check('downforce: auto uses track', resolveDownforce(normalizeBrief(undefined), 'Spa-Francorchamps').level === 'medium');
const setLow = resolveDownforce(normalizeBrief({ downforce: 'low' }), 'Spa-Francorchamps');
check('downforce: brief override wins', setLow.level === 'low' && setLow.source === 'set');

// 3. Solver and plan respect the minimum pressure.
const at231 = withSetup({ tirePsiLF: 23.1, tirePsiRF: 23.1 }, ['entry_push'], psiLimits);
const r231 = pressureRec(at231);
check('min: 23.1 psi fix still offered, stops at 23.0', !!r231.rec && r231.rec.changeDetails.every((d) => d.after === 23), JSON.stringify(r231.rec?.changeDetails));
check('min: clamped fix shows the limit note', !!r231.rec?.limitNote && /minimum of 23\.0 psi/.test(r231.rec.limitNote), r231.rec?.limitNote ?? 'none');
check('min: clamped title shows the real new value', !!r231.rec && /23\.0 psi/.test(r231.rec.title), r231.rec?.title);
const at232 = withSetup({ tirePsiLF: 23.2, tirePsiRF: 23.2 }, ['entry_push'], psiLimits);
const r232 = pressureRec(at232);
check('min: 23.2 psi fix offered at exactly 23.0', !!r232.rec && r232.rec.changeDetails.every((d) => d.after === 23) && r232.rec.limitNote === null, JSON.stringify(r232.rec?.changeDetails));

const at230 = withSetup({ tirePsiLF: 23.0, tirePsiRF: 23.0 }, ['entry_push'], psiLimits);
const r230 = pressureRec(at230);
check('min: no pressure cut at 23.0 psi', !r230.rec);
check('min: plan reports the block', r230.plan.blockedByLimit > 0, String(r230.plan.blockedByLimit));
check('min: other fixes still offered', r230.plan.recommendations.length > 0, String(r230.plan.recommendations.length));

const illegal = withSetup({ tirePsiLF: 22.5, tirePsiRF: 22.5 }, ['entry_push'], psiLimits);
const rIllegal = pressureRec(illegal);
check('min: illegal 22.5 psi never cut lower', !rIllegal.rec);
const illegalPlan = buildPlan(illegal, illegal.debrief, []);
const lowestPsi = Math.min(
  ...illegalPlan.recommendations.flatMap((r) => r.changeDetails.filter((d) => d.key.startsWith('tirePsi')).map((d) => d.after)),
);
check('min: no fix suggests below 23.0 psi', lowestPsi === Infinity || lowestPsi >= 23, String(lowestPsi));

const r230Tyre = solveIssue('My tyres overheat and wear too fast.', at230);
check('solver: pressure tip lists the saved limits', r230Tyre.tips.some((t) => t.title === 'Season/BOP limits' && /min 23\.0 psi/.test(t.detail)), JSON.stringify(r230Tyre.tips.map((t) => t.title)));
const rStuck = solveIssue("The car won't turn in on entry.", illegal);
check('solver: still gives other fixes', rStuck.plan.recommendations.length > 0, rStuck.summary);

// 4. Maximum limits clamp upward changes.
const wingAtMax = withSetup({ rearWing: 5 }, ['mid_loose_fast'], { rearWing: { min: null, max: 5 } });
const wingPlanMax = buildPlan(wingAtMax, wingAtMax.debrief, []);
const wingRecMax = wingPlanMax.recommendations.find((r) => r.changeDetails.some((d) => d.key === 'rearWing'));
check('max: no rear wing increase above 5', !wingRecMax);
check('max: block counted', wingPlanMax.blockedByLimit > 0, String(wingPlanMax.blockedByLimit));

const wingAt48 = withSetup({ rearWing: 4.8 }, ['mid_loose_fast'], { rearWing: { min: null, max: 5 } });
const wingRec48 = buildPlan(wingAt48, wingAt48.debrief, []).recommendations.find((r) => r.changeDetails.some((d) => d.key === 'rearWing'));
const wingDetail = wingRec48?.changeDetails.find((d) => d.key === 'rearWing');
check('max: 4.8 wing stops at 5.0', wingDetail?.after === 5 && !!wingRec48?.limitNote, `${wingDetail?.after} | ${wingRec48?.limitNote}`);
check('max: limit note names the maximum', !!wingRec48?.limitNote && /maximum of 5\.0/.test(wingRec48.limitNote), wingRec48?.limitNote ?? 'none');

// 4b. Clamp edge cases.
const mixedIllegal = withSetup({ tirePsiLF: 22.5, tirePsiRF: 23.5 }, ['entry_push'], psiLimits);
const mixedPlan = buildPlan(mixedIllegal, mixedIllegal.debrief, []);
const mixedPsi = mixedPlan.recommendations.flatMap((r) => r.changeDetails.filter((d) => d.key.startsWith('tirePsi')));
check('edge: illegal LF is never raised by a lowering rule', mixedPsi.length === 0, JSON.stringify(mixedPsi));
check('edge: blocked pressure pair is counted', mixedPlan.blockedByLimit > 0, String(mixedPlan.blockedByLimit));

const partial = withSetup({ tirePsiLF: 23.1, tirePsiRF: 23.4 }, ['entry_push'], psiLimits);
const partialRec = pressureRec(partial).rec;
check(
  'edge: partial clamp stops LF at 23.0 and keeps RF at 23.2',
  !!partialRec && partialRec.changeDetails.some((d) => d.key === 'tirePsiLF' && d.after === 23) && partialRec.changeDetails.some((d) => d.key === 'tirePsiRF' && d.after === 23.2),
  JSON.stringify(partialRec?.changeDetails),
);
check('edge: partial clamp title says limit applied', !!partialRec && /\(stopped at season\/BOP limit\)$/.test(partialRec.title), partialRec?.title);
check('edge: partial clamp note names only LF', !!partialRec?.limitNote && /^LF pressure stops/.test(partialRec.limitNote) && !/RF pressure/.test(partialRec.limitNote), partialRec?.limitNote ?? 'none');

const appliedClamp = applyRecommendation(at231, r231.rec!);
check('edge: applying a clamped fix sets both fronts to 23.0', appliedClamp.params.tirePsiLF === 23 && appliedClamp.params.tirePsiRF === 23, `${appliedClamp.params.tirePsiLF}/${appliedClamp.params.tirePsiRF}`);
check('edge: applying records the rule', appliedClamp.appliedRules.length === at231.appliedRules.length + 1);

const wingOver = withSetup({ rearWing: 6 }, ['exit_push'], { rearWing: { min: null, max: 5 } });
const wingOverRec = buildPlan(wingOver, wingOver.debrief, []).recommendations.find((r) => r.changeDetails.some((d) => d.key === 'rearWing'));
const wingOverDetail = wingOverRec?.changeDetails.find((d) => d.key === 'rearWing');
check('edge: illegal wing above max can still move down to 5.0', wingOverDetail?.after === 5 && wingOverRec?.limitNote === null, `${wingOverDetail?.after} | ${wingOverRec?.limitNote}`);
const wingOverPlan = buildPlan(wingOver, ['mid_loose_fast'], []);
check('edge: illegal wing above max blocks the increase', !wingOverPlan.recommendations.some((r) => r.changeDetails.some((d) => d.key === 'rearWing')) && wingOverPlan.blockedByLimit > 0, String(wingOverPlan.blockedByLimit));

const wingMax = withSetup({ rearWing: 4.8 }, ['mid_loose_fast'], { rearWing: { min: null, max: 5 } });
check(
  'edge: Setup Lab max clamps an upward edit to 5.0',
  setParam(wingMax, 'rearWing', 9).params.rearWing === 5,
  String(setParam(wingMax, 'rearWing', 9).params.rearWing),
);

// 5. Setup Lab edits stay inside the brief limits.
const clamped = setParam(at232, 'tirePsiLF', 22.5);
check('lab: slider edit clamps to the 23.0 psi minimum', clamped.params.tirePsiLF === 23, String(clamped.params.tirePsiLF));
const saved = updateBrief(base, normalizeBrief({ season: '2026 S1', bopNote: 'GT3 +10 kg', weatherNote: 'Air 24C', downforce: 'high', limits: psiLimits }));
check('brief: updateBrief saves', saved.brief.season === '2026 S1' && saved.brief.limits.tirePsiLF?.min === 23);

// 5b. Raw file fields and baseline resets also stay inside the brief limits.
const limitClamped = updateBrief(base, normalizeBrief({ limits: { tirePsiLF: { min: 25, max: null } } }));
const clampedRawPsi = limitClamped.rawFields.find((field) => field.name === 'lfTireColdPressPa');
check(
  'brief: saving a higher minimum raises the current setup value',
  limitClamped.params.tirePsiLF === 25 &&
    !!clampedRawPsi &&
    Math.abs(clampedRawPsi.value - 25 * 6894.757293168) < 0.01,
  `${limitClamped.params.tirePsiLF} | ${clampedRawPsi?.value}`,
);
const rawPsiIndex = saved.rawFields.findIndex((field) => field.name === 'lfTireColdPressPa');
const rawPsiLow = updateRawField(saved, rawPsiIndex, 22 * 6894.757293168);
check(
  'lab: raw file field clamps to the 23.0 psi minimum',
  rawPsiIndex >= 0 && (rawPsiLow.params.tirePsiLF ?? 0) >= 23 - 1e-6 && Math.abs(rawPsiLow.rawFields[rawPsiIndex].value - 23 * 6894.757293168) < 0.01,
  String(rawPsiLow.params.tirePsiLF),
);
const rawWingIndex = wingMax.rawFields.findIndex((field) => field.name === 'rWingSetting');
const rawWingHigh = updateRawField(wingMax, rawWingIndex, 9);
check(
  'lab: raw file field clamps to the 5.0 rear wing maximum',
  rawWingIndex >= 0 && rawWingHigh.params.rearWing === 5 && rawWingHigh.rawFields[rawWingIndex].value === 5,
  String(rawWingHigh.params.rearWing),
);
const baselinePsi = base.reference.params.tirePsiLF as number;
const raisedMin = Number((baselinePsi + 1).toFixed(1));
const resetSetup = withSetup({ tirePsiLF: raisedMin + 1 }, [], { tirePsiLF: { min: raisedMin, max: null } });
const resetPsi = resetParam(resetSetup, 'tirePsiLF');
check(
  'lab: reset to baseline stops at the season/BOP minimum',
  resetPsi.params.tirePsiLF === raisedMin,
  String(resetPsi.params.tirePsiLF),
);
const bulkReset = resetSetupToBaseline(resetSetup);
const bulkPsi = bulkReset.params.tirePsiLF ?? 0;
check(
  'lab: reset setup to baseline stops at the season/BOP minimum',
  Math.abs(bulkPsi - raisedMin) < 1e-6,
  String(bulkPsi),
);

// 6. Preflight check.
const illegalChecks = getPreflightChecks(illegal);
const bopCheck = illegalChecks.find((c) => c.id === 'bop-limits');
check('preflight: flags 22.5 psi below the 23.0 psi minimum', !!bopCheck && bopCheck.severity === 'error' && /22\.5/.test(bopCheck.detail), bopCheck?.detail ?? 'missing');
const okChecks = getPreflightChecks(at232);
check('preflight: passes inside the limit', okChecks.find((c) => c.id === 'bop-limits')?.severity === 'pass');

// 7. Export and packet keep the brief.
const csv = buildCsvExport(saved);
check('csv: includes season and limits', csv.includes('# Season,2026 S1') && csv.includes('# BOP,GT3 +10 kg') && /Season\/BOP limits,.*min 23\.0 psi/.test(csv));
check('json: includes brief limits', JSON.parse(buildJsonExport(saved)).setup.brief.limits.tirePsiLF.min === 23);
const pkt = buildGaragePacket([saved], []);
const parsed = parseGaragePacket(pkt);
check('packet: brief survives roundtrip', parsed.ok && parsed.setups[0].brief.limits.tirePsiLF?.min === 23 && parsed.setups[0].brief.season === '2026 S1');
const active = activeBriefLimits(saved.brief);
check('brief: active limits list', active.length === 2 && active.every((item) => /min 23\.0 psi/.test(item.text)), JSON.stringify(active.map((a) => a.text)));

// 8. Built-in current-season limits apply to every GT3 setup, with or without a brief.
check('season: current season is 2027 Season 1', CURRENT_SEASON.label === '2027 Season 1');
check('season: GT3 car gets built-in limits', isGt3Car(base) && seasonLimitsFor(base)?.limits.tirePsiLF?.min === 23);
check(
  'season: LMP2 car has no built-in GT3 limits',
  seasonLimitsFor({ carClass: 'LMP2', carName: 'Dallara P217' }) === null,
);
const fresh: SavedSetup = { ...base, brief: normalizeBrief(undefined) };
check(
  'season: fresh GT3 setup has a 23 psi pressure minimum without a brief',
  getEffectiveLimits('tirePsiLF', fresh.reference.params.tirePsiLF, fresh.brief, fresh).min === 23,
  JSON.stringify(getEffectiveLimits('tirePsiLF', fresh.reference.params.tirePsiLF, fresh.brief, fresh)),
);
const lmp2Car = { carClass: 'LMP2', carName: 'Dallara P217' };
const lmp2Min = getEffectiveLimits('tirePsiLF', base.reference.params.tirePsiLF, undefined, lmp2Car).min;
check('season: non-GT3 car keeps the garage pressure range', lmp2Min === garagePsi.min, String(lmp2Min));
check(
  'season: Setup Lab edit cannot go below 23 psi without a brief',
  setParam(fresh, 'tirePsiLF', 22).params.tirePsiLF === 23,
  String(setParam(fresh, 'tirePsiLF', 22).params.tirePsiLF),
);
const looseBrief = normalizeBrief({ limits: { tirePsiLF: { min: 18, max: null } } });
const looseMin = getEffectiveLimits('tirePsiLF', fresh.reference.params.tirePsiLF, looseBrief, fresh).min;
check('season: a brief cannot loosen the built-in minimum', looseMin === 23, String(looseMin));
const freshRawIdx = fresh.rawFields.findIndex((field) => field.name === 'lfTireColdPressPa');
const freshRawLow = updateRawField(fresh, freshRawIdx, 21 * 6894.757293168);
check(
  'season: raw file field cannot go below 23 psi without a brief',
  freshRawIdx >= 0 && (freshRawLow.params.tirePsiLF ?? 0) >= 23 - 1e-6,
  String(freshRawLow.params.tirePsiLF),
);
const fresh235: SavedSetup = {
  ...fresh,
  params: { ...fresh.params, tirePsiLF: 23.5, tirePsiRF: 23.5 },
  debrief: ['entry_push'],
};
const freshRec = buildPlan(fresh235, fresh235.debrief, []).recommendations.find((r) =>
  r.changeDetails.some((d) => d.key.startsWith('tirePsi')),
);
check(
  'season: advice stops at the built-in 23 psi minimum without a brief',
  !!freshRec && freshRec.changeDetails.every((d) => d.after >= 23),
  JSON.stringify(freshRec?.changeDetails),
);
const rawLowSetup: SavedSetup = { ...fresh, params: { ...fresh.params, tirePsiLF: 22.5 } };
const seasonCheck = getPreflightChecks(rawLowSetup).find((c) => c.id === 'bop-limits');
check(
  'season: preflight flags 22.5 psi without a brief',
  !!seasonCheck && seasonCheck.severity === 'error' && /season\/BOP minimum 23\.0/.test(seasonCheck.detail),
  seasonCheck?.detail ?? 'missing',
);
const storedLow: SavedSetup = {
  ...fresh,
  rawFields: fresh.rawFields.map((field) =>
    field.name === 'lfTireColdPressPa' ? { ...field, value: 21 * 6894.757293168 } : field,
  ),
  params: { ...fresh.params, tirePsiLF: 21 },
};
const normalizedLow = normalizeSetupRecord(storedLow);
check(
  'season: a loaded setup is moved up to the 23 psi minimum',
  !!normalizedLow && (normalizedLow.params.tirePsiLF ?? 0) >= 23 - 1e-6,
  String(normalizedLow?.params.tirePsiLF),
);
const clampedSetup = clampSetupToLimits(storedLow);
check('season: clamp helper moves 21 psi to 23', clampedSetup.params.tirePsiLF === 23, String(clampedSetup.params.tirePsiLF));
const builtInCsv = buildCsvExport(withSetup({ tirePsiLF: 24 }, [], {}));
check('csv: includes the built-in season limits', builtInCsv.includes('# Built-in season limits,LF pressure min 23.0 psi'));

// 9. iRacing setup folder matching.
check(
  'folder: exact car folder match',
  bestFolderMatch(['ferrari488gt3evo', 'mercedesamggt3evo'], ['Ferrari 488 GT3 Evo', 'ferrarievogt3']) ===
    'ferrari488gt3evo',
);
check('folder: spa matches a spa-qual setup', bestFolderMatch(['spa', 'monza', 'suzuka'], ['spa-qual', 'qual']) === 'spa');
check(
  'folder: monza matches the full track name',
  bestFolderMatch(['spa', 'monza'], ['Autodromo Nazionale Monza']) === 'monza',
);
check('folder: remembered folder wins', bestFolderMatch(['spa', 'spa_2011'], ['spa'], 'spa_2011') === 'spa_2011');
check('folder: unknown track does not match', bestFolderMatch(['spa', 'monza'], ['somewhere else']) === null);
check('folder: created folder name is normalized', normalizeFolderName('Spa-Francorchamps') === 'spafrancorchamps');
check('folder: other car does not match a GT3 folder', scoreFolderName('dallarap217', ['Ferrari 488 GT3 Evo']) === 0);

// 10. Track name normalization in duplicate detection.
const fpSpa = setupFingerprint({ ...base, track: 'Spa-Francorchamps' });
const fpSpaShort = setupFingerprint({ ...base, track: 'spa' });
check('track: Spa-Francorchamps and spa share a fingerprint', fpSpa === fpSpaShort, `${fpSpa} vs ${fpSpaShort}`);
check('track: normalizeTrackName maps Spa-Francorchamps to spa', normalizeTrackName('Spa-Francorchamps') === 'spa');
const fpMonza = setupFingerprint({ ...base, track: 'Autodromo Nazionale Monza' });
const fpMonzaShort = setupFingerprint({ ...base, track: 'monza' });
check('track: Monza spellings share a fingerprint', fpMonza === fpMonzaShort);

// 11. Create a setup in the browser without uploading a file.
const createdSetup = createBlankSetup('ferrarievogt3', 'Spa-Francorchamps', []);
check('create: builds a setup with chosen car and track', createdSetup.carName === 'Ferrari 488 GT3 Evo' && createdSetup.track === 'Spa-Francorchamps');
check('create: car catalog and track list are populated', Object.keys(CAR_CATALOG).length >= 10 && TRACKS.length >= 10);

console.log(failed ? `\n${failed} CHECK(S) FAILED` : '\nALL BRIEF CHECKS PASSED');
process.exit(failed ? 1 : 0);
