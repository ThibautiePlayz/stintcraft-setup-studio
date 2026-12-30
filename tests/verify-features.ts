import { buildPlan, feedbackStatsFor, summarizeFeedback, carFeedbackKey, ruleInfoBySignature, type Recommendation } from '../src/lib/advice';
import { computeBalance } from '../src/lib/analysis';
import { computeConditionEffect, DEFAULT_CONDITIONS } from '../src/lib/conditions';
import { matchDebriefText } from '../src/lib/nlp';
import { buildGaragePacket, mergeGarages, parseGaragePacket } from '../src/lib/packet';
import { createRunEntry, parseLapTime, formatLapTime, compareRunEntries } from '../src/lib/runs';
import { computeBalanceSetupForTest } from './helpers';
import {
  buildEncryptedTeamFile,
  pushTeamGarage,
  pullTeamGarage,
  syncTeamGarage,
  readEncryptedTeamFile,
  teamRoomId,
} from '../src/lib/sync';
import { buildExampleTelemetryCsv, parseTelemetryFile, TELEMETRY_CSV_HEADERS } from '../src/lib/telemetry';
import { explainForecast, getPreflightChecks, preflightSummary } from '../src/lib/trust';
import type { AdviceFeedbackEntry, RunEntry, SavedSetup } from '../src/types';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
  if (!cond) {
    failures += 1;
    console.log('FAIL', name, detail);
  } else {
    console.log('ok  ', name, detail);
  }
}

const baseSetup = computeBalanceSetupForTest();

// --- conditions ---
const neutral = computeConditionEffect(DEFAULT_CONDITIONS);
check('neutral conditions no effect', !neutral.applied && neutral.overallDelta === 0);
const wet = computeConditionEffect({ trackTempC: 28, trackState: 'wet', rubber: 'medium', tyreAgeLaps: null });
check('wet conditions applied', wet.applied && wet.overallDelta !== 0, `delta ${wet.overallDelta}`);
const hotOld = computeConditionEffect({ trackTempC: 48, trackState: 'dry', rubber: 'rubbered', tyreAgeLaps: 22 });
check('hot worn conditions applied', hotOld.applied && hotOld.factors.length >= 3, `delta ${hotOld.overallDelta}`);
const noCondBalance = computeBalance(baseSetup.params, baseSetup.reference.params, 'base');
const wetBalance = computeBalance(baseSetup.params, baseSetup.reference.params, 'base', { trackTempC: 24, trackState: 'wet', rubber: 'green', tyreAgeLaps: 14 });
check('balance includes conditions', wetBalance.overall !== noCondBalance.overall && wetBalance.conditionEffect.applied, `${noCondBalance.overall} -> ${wetBalance.overall}`);
check('balance result has condition effect', Boolean(noCondBalance.conditionEffect) && noCondBalance.conditionEffect.applied === false);

// --- telemetry CSV ---
const csv = buildExampleTelemetryCsv();
check('csv header count matches template', csv.split('\n')[0] === TELEMETRY_CSV_HEADERS.join(','));
const csvFile = new File([csv], 'example-telemetry.csv', { type: 'text/csv' });
const csvRes = await parseTelemetryFile(csvFile);
if (!csvRes.ok) {
  check('csv parse', false, csvRes.error);
} else {
  const s = csvRes.summary;
  check('csv parse laps', s.laps.length === 2, `laps=${s.laps.length} best=${s.bestLapMs} dur=${s.durationS}`);
  check('csv lap times near 72s', s.bestLapMs !== null && Math.abs(s.bestLapMs - 72000) < 2500, `best=${s.bestLapMs}`);
  check('csv tyre temps built', s.tyreTemps !== null && s.tyreTemps.corners.lf.middle !== null, JSON.stringify(s.tyreTemps?.corners.lf));
  check('csv pressure built', s.tyrePressurePsi !== null && (s.tyrePressurePsi.lf ?? 0) > 20, JSON.stringify(s.tyrePressurePsi));
  check('csv phase hint', s.phaseHint !== null, JSON.stringify(s.phaseHint));
  check('csv speed range', s.topSpeedKmh > 180 && s.topSpeedKmh < 260, `top=${s.topSpeedKmh}`);
}

// --- synthetic IBT ---
function makeIbt(): Uint8Array {
  const channels: { name: string; type: number; offset: number; unit: string }[] = [
    { name: 'Speed', type: 4, offset: 0, unit: 'm/s' },
    { name: 'Throttle', type: 4, offset: 4, unit: '%' },
    { name: 'Brake', type: 4, offset: 8, unit: '%' },
    { name: 'SteeringWheelAngle', type: 4, offset: 12, unit: 'rad' },
    { name: 'LatAccel', type: 4, offset: 16, unit: 'm/s^2' },
    { name: 'LapDistPct', type: 4, offset: 20, unit: '%' },
    { name: 'Lap', type: 2, offset: 24, unit: '' },
    { name: 'FuelLevel', type: 4, offset: 28, unit: 'L' },
    { name: 'LFtempL', type: 4, offset: 32, unit: 'C' },
    { name: 'LFtempM', type: 4, offset: 36, unit: 'C' },
    { name: 'LFtempR', type: 4, offset: 40, unit: 'C' },
    { name: 'RFtempL', type: 4, offset: 44, unit: 'C' },
    { name: 'RFtempM', type: 4, offset: 48, unit: 'C' },
    { name: 'RFtempR', type: 4, offset: 52, unit: 'C' },
    { name: 'LFpress', type: 4, offset: 56, unit: 'kPa' },
  ];
  const bufLen = 64;
  const tickRate = 10;
  const seconds = 30;
  const rows = seconds * tickRate + 1;
  const sessionInfo = 'WeekendInfo:\n TrackName: test\n';
  const headerSize = 112;
  const diskSub = 32;
  const sessionOffset = headerSize + diskSub;
  const varOffset = sessionOffset + sessionInfo.length;
  const dataOffset = varOffset + channels.length * 144;
  const total = dataOffset + rows * bufLen;
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, 2, true);
  view.setInt32(8, tickRate, true);
  view.setInt32(16, sessionInfo.length, true);
  view.setInt32(20, sessionOffset, true);
  view.setInt32(24, channels.length, true);
  view.setInt32(28, varOffset, true);
  view.setInt32(32, 1, true);
  view.setInt32(36, bufLen, true);
  view.setInt32(52, dataOffset, true);
  bytes.set(new TextEncoder().encode(sessionInfo), sessionOffset);
  channels.forEach((ch, i) => {
    const base = varOffset + i * 144;
    view.setInt32(base, ch.type, true);
    view.setInt32(base + 4, ch.offset, true);
    view.setInt32(base + 8, 1, true);
    bytes.set(new TextEncoder().encode(ch.name), base + 16);
    bytes.set(new TextEncoder().encode(ch.unit), base + 112);
  });
  for (let r = 0; r < rows; r += 1) {
    const t = r / tickRate;
    const lap = Math.floor(t / 15) + 1;
    const pct = (t % 15) / 15;
    const base = dataOffset + r * bufLen;
    const shape = Math.sin(Math.PI * ((pct - 0.2) / 0.3));
    const cornering = pct > 0.2 && pct < 0.5;
    view.setFloat32(base + 0, cornering ? 45 - 10 * shape : 55, true);
    view.setFloat32(base + 4, cornering ? 0.4 : 1, true);
    view.setFloat32(base + 8, cornering && pct < 0.3 ? 0.6 : 0, true);
    view.setFloat32(base + 12, cornering ? 0.45 * shape : 0, true);
    view.setFloat32(base + 16, cornering ? 18 * shape : 0, true);
    view.setFloat32(base + 20, pct, true);
    view.setInt32(base + 24, lap, true);
    view.setFloat32(base + 28, 40 - t * 0.05, true);
    for (let i = 0; i < 6; i += 1) view.setFloat32(base + 32 + i * 4, 80 + i, true);
    view.setFloat32(base + 56, 165, true);
  }
  return bytes;
}
const ibtBytes = makeIbt();
const ibtFile = new File([ibtBytes.buffer as ArrayBuffer], 'test-run.ibt', { type: 'application/octet-stream' });
const ibtRes = await parseTelemetryFile(ibtFile);
if (!ibtRes.ok) {
  check('ibt parse', false, ibtRes.error);
} else {
  const s = ibtRes.summary;
  check('ibt parse laps', s.laps.length === 2, `laps=${s.laps.length} best=${s.bestLapMs} dur=${s.durationS}`);
  check('ibt lap time 15s', s.bestLapMs !== null && Math.abs(s.bestLapMs - 15000) < 300, `best=${s.bestLapMs}`);
  check('ibt tyre temp LF', s.tyreTemps?.corners.lf.outer === 80 && s.tyreTemps?.corners.lf.inner === 82, JSON.stringify(s.tyreTemps?.corners.lf));
  check('ibt RF temp orientation', s.tyreTemps?.corners.rf.inner === 83 && s.tyreTemps?.corners.rf.outer === 85, JSON.stringify(s.tyreTemps?.corners.rf));
  check('ibt pressure psi', s.tyrePressurePsi !== null && Math.abs((s.tyrePressurePsi.lf ?? 0) - 23.9) < 0.2, `${s.tyrePressurePsi?.lf}`);
  check('ibt speed top', s.topSpeedKmh > 150 && s.topSpeedKmh < 230, `top=${s.topSpeedKmh}`);
  check('ibt fuel used', s.fuelUsedL !== null && s.fuelUsedL > 1, `fuel=${s.fuelUsedL}`);
}
// bad telemetry
const bad = await parseTelemetryFile(new File(['hello'], 'bad.csv'));
check('bad csv rejected', !bad.ok, bad.ok ? '' : bad.error);

// --- NLP ---
const nlpCases: [string, string[]][] = [
  ["Won't turn in on entry, then pushes in slow corners", ['entry_push', 'mid_push_slow']],
  ['Snap oversteer on throttle out of slow corners', ['exit_snap']],
  ['Rear steps out under braking and the front locks', ['entry_lock', 'entry_loose', 'brake_instability']],
  ['Wheelspin on exit and snaps sideways on power', ['exit_wheelspin', 'exit_snap']],
  ['Tight mid-corner, front bottoms out over crests', ['apex_no_rotation', 'bottoming_front']],
  ['Harsh over kerbs', ['kerb_harsh']],
  ['Loose in fast corners, tight in slow corners', ['mid_push_slow', 'mid_loose_fast']],
  ['It pushes on entry and snaps on exit over the kerbs', ['entry_push', 'exit_snap', 'kerb_harsh']],
];
for (const [text, expect] of nlpCases) {
  const m = matchDebriefText(text);
  const ids = m.matches.map((x) => x.symptom);
  check(`nlp: ${text}`, expect.every((id) => ids.includes(id)), `got ${ids.join(',')}`);
}
check('nlp empty text', matchDebriefText('').matches.length === 0);
check('nlp does not flag exit push for entry push', !matchDebriefText('It pushes on entry and snaps on exit over the kerbs').matches.some((m) => m.symptom === 'exit_push'));

// --- runs ---
check('lap time parse', parseLapTime('1:23.456') === 83456 && parseLapTime('42.5') === 42500 && parseLapTime('bad') === null);
check('lap time format', formatLapTime(83456) === '1:23.456');
const runA = createRunEntry(baseSetup, { label: 'Baseline run', lapTimeMs: 83456, laps: 5, notes: 'clean' });
const runB = { ...runA, id: 'run-b', params: { ...runA.params, arbFront: (runA.params.arbFront ?? 0) + 1 }, lapTimeMs: 82900 };
const runCmp = compareRunEntries(baseSetup, runA, runB);
check('run compare', runCmp.diffs.length === 1 && runCmp.lapDeltaMs === -556, `diffs=${runCmp.diffs.length} lapDelta=${runCmp.lapDeltaMs}`);

// --- trust preflight ---
const cleanChecks = getPreflightChecks(baseSetup);
check('clean preflight has no errors', preflightSummary(cleanChecks).errors === 0, JSON.stringify(cleanChecks.map((c) => `${c.severity}:${c.id}`)));
const risky: SavedSetup = {
  ...baseSetup,
  params: {
    ...baseSetup.params,
    tirePsiLF: 12,
    tirePsiRF: 12,
    rideHeightFront: (baseSetup.params.rideHeightFront ?? 0) - 8,
    brakeBias: (baseSetup.params.brakeBias ?? 0) + 4,
  },
};
const riskyChecks = getPreflightChecks(risky);
check('risky preflight flags errors and warnings', preflightSummary(riskyChecks).errors >= 1 && preflightSummary(riskyChecks).warnings >= 2, JSON.stringify(riskyChecks.map((c) => `${c.severity}:${c.id}`)));
const explanation = explainForecast(baseSetup, computeBalance(baseSetup.params, baseSetup.reference.params, 'base', baseSetup.conditions));
check('explain forecast assumptions', explanation.assumptions.length >= 3 && explanation.drivers.length >= 0);

// --- feedback in plan ---
const carKey = carFeedbackKey(baseSetup);
const symptom = 'entry_push' as const;
const basePlan = buildPlan({ ...baseSetup, debrief: [symptom] });
const target = basePlan.recommendations[0];
check('plan has recs', basePlan.recommendations.length > 1, `${basePlan.recommendations.length}`);
const feedback: AdviceFeedbackEntry[] = Array.from({ length: 4 }, (_, i) => ({
  id: `fb-${i}`,
  setupId: baseSetup.id,
  ruleId: target.id,
  signature: target.signature,
  title: target.title,
  symptoms: target.addresses,
  carKey,
  carClass: baseSetup.carClass,
  rating: 'worse' as const,
  note: '',
  createdAt: 1000 + i,
}));
const planWithFeedback = buildPlan({ ...baseSetup, debrief: [symptom] }, undefined, feedback);
const boosted = planWithFeedback.recommendations.find((r) => r.id === target.id);
check('feedback stats applied to rec', Boolean(boosted?.feedbackStats) && boosted!.feedbackStats!.worse === 4, JSON.stringify(boosted?.feedbackStats));
check('feedback changes ranking score', Boolean(boosted) && planWithFeedback.recommendations[0].id !== target.id || planWithFeedback.recommendations.find((r) => r.id === target.id)!.score < target.score, `base=${target.score} with=${boosted?.score}`);
check('summarize feedback', summarizeFeedback(feedback).hitRate === 0 && summarizeFeedback(feedback).attempts === 4);
check('rule info by signature', ruleInfoBySignature(target.signature)?.id === target.id);

// --- packet + merge ---
const packetText = buildGaragePacket([baseSetup], feedback);
const parsedPacket = parseGaragePacket(packetText);
check('packet roundtrip', parsedPacket.ok && parsedPacket.setups.length === 1 && parsedPacket.feedback.length === 4);
if (parsedPacket.ok) {
  const remoteSetup = { ...parsedPacket.setups[0], name: 'Remote copy', id: 'setup-remote', updatedAt: 1, teamComments: [{ id: 'c1', author: 'Alex', text: 'Try less wing', createdAt: 5 }] };
  const merged = mergeGarages([baseSetup], [remoteSetup], [], parsedPacket.feedback);
  check('merge adds new setup and feedback', merged.added === 1 && merged.feedbackAdded === 4 && merged.setups.length === 2, JSON.stringify({ added: merged.added, fb: merged.feedbackAdded }));
  const sameName = { ...remoteSetup, name: baseSetup.name, id: 'setup-other' };
  const merged2 = mergeGarages([baseSetup], [sameName], [], []);
  check('merge renames name conflict', merged2.added === 1 && merged2.setups.some((s) => s.name.includes(' 2')), merged2.setups.map((s) => s.name).join(' | '));
}

// --- team sync crypto + relay mock ---
const room = await teamRoomId('Friday Night Team');
check('room id stable', room.length === 40 && room === (await teamRoomId('friday-night-team')));
const teamFile = await buildEncryptedTeamFile({ setups: [baseSetup], feedback }, 'secret-pass', 'Alex');
check('encrypted team file hides data', !teamFile.includes(baseSetup.name) && teamFile.includes('stintcraftTeam'));
const opened = await readEncryptedTeamFile(teamFile, 'secret-pass');
check('decrypt team file', opened.bundle.setups.length === 1 && opened.author === 'Alex');
let wrongFailed = false;
try {
  await readEncryptedTeamFile(teamFile, 'wrong-pass');
} catch {
  wrongFailed = true;
}
check('wrong passphrase rejected', wrongFailed);
check('sync module exports ready', typeof syncTeamGarage === 'function' && typeof pushTeamGarage === 'function' && typeof pullTeamGarage === 'function');

console.log(failures === 0 ? '\nALL FEATURE CHECKS PASSED' : `\n${failures} FEATURE CHECKS FAILED`);
process.exit(failures === 0 ? 0 : 1);
