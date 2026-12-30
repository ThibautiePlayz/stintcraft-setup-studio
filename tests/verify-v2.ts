import { readFileSync, existsSync } from 'node:fs';
import { createSampleSetups } from '../src/data/samples';
import { applyRecommendation, buildPlan } from '../src/lib/advice';
import { buildGarageBackup } from '../src/lib/backup';
import { matchDebriefText } from '../src/lib/nlp';
import { buildGaragePacket, buildPackageFileName, parseGaragePacket } from '../src/lib/packet';
import { solveIssue } from '../src/lib/solver';
import { buildEncryptedTeamFile, readEncryptedTeamFile } from '../src/lib/sync';

let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
  if (!ok) failed += 1;
}

const setups = createSampleSetups();
const setup = setups[0];

const phrase = "It pushes on entry and snaps on exit over the kerbs";
const phraseMatches = matchDebriefText(phrase).matches.map((m) => m.symptom);
check('phrase: push entry + snap exit + kerbs', ['entry_push', 'exit_snap', 'kerb_harsh'].every((s) => phraseMatches.includes(s as never)), phraseMatches.join(','));

const cases: { text: string; want: string; forbid?: string }[] = [
  { text: "The car won't turn in on entry.", want: 'entry_push' },
  { text: 'The rear snaps on exit when I get on the throttle.', want: 'exit_snap' },
  { text: 'The front left locks under braking.', want: 'entry_lock' },
  { text: 'It spins the rear wheels out of slow corners.', want: 'exit_wheelspin' },
  { text: 'The car pushes in fast corners.', want: 'mid_push_fast' },
  { text: 'My car understeers.', want: 'entry_push' },
  { text: 'My car oversteers.', want: 'mid_loose_slow' },
  { text: 'The car is loose under braking.', want: 'entry_loose', forbid: 'exit_snap' },
  { text: 'It is unstable under braking.', want: 'brake_instability' },
  { text: 'The front bottoms out over bumps.', want: 'bottoming_front' },
  { text: 'The rear scrapes over the kerbs.', want: 'kerb_harsh' },
  { text: 'It bounces and crashes over the kerbs.', want: 'kerb_harsh' },
  { text: 'I get wheelspin out of hairpins.', want: 'exit_wheelspin' },
  { text: 'The car pushes in slow corners.', want: 'mid_push_slow' },
  { text: 'It is loose in fast corners.', want: 'mid_loose_fast' },
  { text: 'The rear steps out when I brake.', want: 'entry_loose' },
  { text: 'The car snaps and spins out.', want: 'exit_snap' },
];

for (const item of cases) {
  const m = matchDebriefText(item.text).matches.map((x) => x.symptom);
  const ok = m.includes(item.want as never) && (!item.forbid || !m.includes(item.forbid as never));
  check(`match: ${item.text} → ${item.want}`, ok, m.join(',') || 'none');
}

const solve = (text: string) => solveIssue(text, setup);
const s1 = solve("The car won't turn in on entry and the rear snaps on exit.");
check('solver: finds symptoms', s1.symptoms.includes('entry_push') && s1.symptoms.includes('exit_snap'), s1.symptoms.join(','));
check('solver: gives recommendation', s1.plan.recommendations.length > 0 && s1.heardLabels.length > 0, s1.summary);

const s2 = solve('My car understeers.');
check('solver: bare understeer gives a fix', s2.symptoms.includes('entry_push') && s2.plan.recommendations.length > 0, s2.summary);

const s3 = solve('My tyres overheat and wear too fast.');
check('solver: tyre tip without false symptom', s3.tips.some((t) => /Tyre/.test(t.title)) && s3.symptoms.length === 0, `${s3.symptoms.join(',')} | ${s3.tips.length}`);

const s4 = solve('I have no idea what is wrong.');
check('solver: vague input asks for detail', s4.symptoms.length === 0 && s4.plan.recommendations.length === 0, s4.summary);

const s5 = solve('');
check('solver: empty query returns empty', s5.summary === '' && s5.symptoms.length === 0);

const top = s1.plan.recommendations[0];
const applied = applyRecommendation(setup, top);
const after = buildPlan(applied, s1.symptoms, []);
check('apply: removes applied fix from next plan', !after.recommendations.some((r) => r.signature === top.signature) && after.hiddenByApplication > 0, `hidden ${after.hiddenByApplication}`);
check('apply: changes a mapped param', JSON.stringify(applied.params) !== JSON.stringify(setup.params));

const pkt = buildGaragePacket([setup], []);
check('packet: new key', JSON.parse(pkt).stintcraftPacket === 1 && JSON.parse(pkt).pitwallPacket === undefined);
const parsedPkt = parseGaragePacket(pkt);
check('packet: roundtrip', parsedPkt.ok && parsedPkt.setups.length === 1);
check('packet: file name', buildPackageFileName().endsWith('.stintcraft') && buildPackageFileName().startsWith('stintcraft-garage-'));

const legacyPkt = 'tests/fixtures/packet-import-test.pitwall';
if (existsSync(legacyPkt)) {
  const lp = parseGaragePacket(readFileSync(legacyPkt, 'utf8'));
  check('packet: legacy .pitwall opens', lp.ok && lp.setups.length > 0);
}

const backup = JSON.parse(buildGarageBackup([setup], []));
check('backup: new key and version', backup.stintcraftBackup === 1 && backup.pitwallBackup === undefined && backup.appVersion === '2.0');

const oldTeam = 'tests/fixtures/team-export.pwteam';
if (existsSync(oldTeam)) {
  try {
    const res = await readEncryptedTeamFile(readFileSync(oldTeam, 'utf8'), 'pitwall-test-pass');
    check('team file: legacy .pwteam opens', res.bundle.setups.length > 0, `setups ${res.bundle.setups.length}`);
  } catch (error) {
    check('team file: legacy .pwteam opens', false, error instanceof Error ? error.message : String(error));
  }
}
const newTeam = await buildEncryptedTeamFile({ setups: [setup], feedback: [] }, 'test-pass-123', 'Alex');
check('team file: new key', JSON.parse(newTeam).stintcraftTeam === 1 && JSON.parse(newTeam).pitwallTeam === undefined);
const readNew = await readEncryptedTeamFile(newTeam, 'test-pass-123');
check('team file: roundtrip', readNew.author === 'Alex' && readNew.bundle.setups.length === 1);
let wrongPass = false;
try {
  await readEncryptedTeamFile(newTeam, 'wrong');
} catch {
  wrongPass = true;
}
check('team file: wrong passphrase rejected', wrongPass);

console.log(failed ? `\n${failed} CHECK(S) FAILED` : '\nALL V2 CHECKS PASSED');
process.exit(failed ? 1 : 0);
