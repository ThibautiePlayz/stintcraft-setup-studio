import { resolveCar, resolveTrack, TRACKS } from '../src/data/cars';
import { LMU_BOP, lmuBopForTrack } from '../src/data/lmuBop';
import {
  LMU_TRACK_NAMES,
  lmuTrackCandidates,
  lmuTrackFolder,
  resolveLmuCar,
  resolveLmuTrack,
} from '../src/data/lmuCatalog';
import { createSampleSetups } from '../src/data/samples';
import { createLmuTemplateSetups } from '../src/data/lmuSamples';
import { analyzePurpose } from '../src/lib/purpose';
import { setActiveGame, isLmu } from '../src/lib/game';
import { buildSvmExportText, importSetupFile, setupFromSvmText } from '../src/lib/setupOps';
import { lmuWingSettingMax, seasonLimitsFor } from '../src/lib/seasonLimits';
import { formatParamWithUnit, deriveParams, PARAM_META } from '../src/lib/params';
import { buildSvm, parseSvm } from '../src/lib/svm';
import { solveIssue } from '../src/lib/solver';
import { getPreflightChecks } from '../src/lib/trust';
import { previewDroppedLmuSetup, trackGuessForLmuDrop } from '../src/lib/lmuFolder';
import type { RawField } from '../src/types';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
  if (!cond) {
    failures += 1;
    console.log('FAIL', name, detail);
  } else {
    console.log('ok  ', name, detail);
  }
}
function near(a: number | null | undefined, b: number, tol = 0.01): boolean {
  return typeof a === 'number' && Math.abs(a - b) <= tol;
}

// --- game switch ---
setActiveGame('lmu');
check('LMU mode active', isLmu());
const lmuDemos = createSampleSetups();
check(
  'LMU garage has 1 real .svm demo',
  lmuDemos.length === 1 && lmuDemos[0].id === 'lmu-sample-bmw-m4-spa-mid-df-5-2' && lmuDemos[0].source.kind === 'sample',
);
check('LMU keeps 8 real .svm templates for blank setups', createLmuTemplateSetups().length === 8);
check('LMU car catalog resolves BMW M4 class', resolveCar('BMW_M4_LMGT3 GT3 WEC2025').carClass === 'LMGT3');
check('LMU resolveTrack maps Spa alias', resolveTrack('Circuit de Spa-Francorchamps') === 'Spa');
check('LMU tracks are alphabetical', TRACKS.slice().sort((a, b) => a.localeCompare(b)).join('|') === TRACKS.join('|'));
check('LMU track list has 23 tracks', TRACKS.length === 23 && LMU_TRACK_NAMES.length === 23);
check('LMU track folder and aliases', lmuTrackFolder('Spa-Francorchamps') === 'Spa' && lmuTrackCandidates('Spa').includes('Spa Endurance'));
check('LMU car lookup', resolveLmuCar('GT3 McLaren_720S_LMGT3_Evo WEC2025')?.carClass === 'LMGT3');
check('LMU unknown track is null', resolveLmuTrack('Not A Real Track') === null);

// --- official BoP V1.5.0.2 data ---
const tracks = Object.keys(LMU_BOP);
check('BoP has 23 track groups', tracks.length === 23, `${tracks.length}`);
check(
  'BoP rows complete for every track',
  tracks.every((key) => Object.keys(LMU_BOP[key].gt3).length === 10 && Object.keys(LMU_BOP[key].hypercar).length === 14),
);
const spaBmw = LMU_BOP.Spa.gt3['lmu_bmw_m4_lmgt3'];
check('Spa BMW GT3 BoP values', spaBmw.massKg === 1412 && spaBmw.powerPct === 96 && spaBmw.energyMj === 664);
check('Spa BMW GT3 wing/ride window', spaBmw.minWingDeg === -2.3 && spaBmw.maxWingDeg === 4.6 && spaBmw.minRideHeightMm === 50);
const spaMclaren = LMU_BOP.Spa.gt3['lmu_mclaren_720s_lmgt3'];
check('Spa McLaren GT3 BoP values', spaMclaren.massKg === 1445 && spaMclaren.powerPct === 90 && spaMclaren.minWingDeg === 1.75 && spaMclaren.maxWingDeg === 10.7);
const spaHyper = LMU_BOP.Spa.hypercar['lmu_bmw_m_hybrid_v8'];
check('Spa BMW Hypercar BoP values', spaHyper.massKg === 1123 && spaHyper.powerKw === 471 && spaHyper.energyMj === 905 && spaHyper.dockingS === 1);
check('BoP track lookup by layout', lmuBopForTrack('Spa Endurance')?.track === 'Spa');
check('BoP lookup unknown track', lmuBopForTrack('Unknown') === null);

// --- samples and units ---
const samples = createLmuTemplateSetups();
const bmw = samples[0];
const mclaren = samples[2];
const hyper = samples[5];
const lmp3 = samples[6];
check('BMW sample has svmMeta and raw fields', Boolean(bmw.svmMeta?.rawText) && bmw.rawFields.length > 50);
check('BMW sample derived LMGT3 params', near(bmw.params.rideHeightFront, 50, 0.01) && near(bmw.params.brakeBias, 48.3, 0.2), `${bmw.params.rideHeightFront} / ${bmw.params.brakeBias}`);
check('LMU pressure meta is kPa', PARAM_META.tirePsiLF.unit === 'kPa' && formatParamWithUnit('tirePsiLF', 136).includes('kPa'));
check('BMW pressure derived in kPa', near(bmw.params.tirePsiLF, 136, 0.5) && near(bmw.params.tirePsiRR, 136, 0.5), `${bmw.params.tirePsiLF}`);
check('Hypercar sample class', hyper.carClass === 'Hypercar' && hyper.carId === 'lmu_bmw_m_hybrid_v8');
check('LMP3 sample class', lmp3.carClass === 'LMP3');

// --- BoP limits ---
const bmwLimits = seasonLimitsFor(bmw);
check('BMW Spa BoP limits exist', Boolean(bmwLimits) && bmwLimits?.season.includes('1.5.0.2'));
check('BMW Spa rear wing limit converted to settings', bmwLimits?.limits.rearWing?.min === 0 && bmwLimits?.limits.rearWing?.max === 11, `${bmwLimits?.limits.rearWing?.max}`);
check('BMW Spa ride height min', bmwLimits?.limits.rideHeightFront?.min === 50 && bmwLimits?.limits.rideHeightRear?.min === 50);
check('BMW Spa BoP note has mass and power', Boolean(bmwLimits?.note.includes('1412 kg') && bmwLimits?.note.includes('96%')));
const mclarenLimits = seasonLimitsFor(mclaren);
check('McLaren Spa wing setting max', mclarenLimits?.limits.rearWing?.max === 29, `${mclarenLimits?.limits.rearWing?.max}`);
const hyperLimits = seasonLimitsFor(hyper);
check('Hypercar BoP returns note only', Boolean(hyperLimits) && Object.keys(hyperLimits?.limits ?? {}).length === 0 && Boolean(hyperLimits?.note.includes('not setup sliders')));
check('Hypercar BoP note has mass and energy', Boolean(hyperLimits?.note.includes('1123 kg') && hyperLimits?.note.includes('905 MJ')));
check('LMP3 has no BoP slider limits', seasonLimitsFor(lmp3) === null);
check('lmuWingSettingMax guard', lmuWingSettingMax(null, 0, 5) === 20);

// --- .svm round trip ---
const sourceText = bmw.svmMeta?.rawText ?? '';
const parsedSource = parseSvm(sourceText);
const exportedSame = buildSvmExportText(bmw);
const parsedSame = parseSvm(exportedSame);
check('SVM unchanged export keeps field count', parsedSame.fields.length === parsedSource.fields.length);
check(
  'SVM unchanged export keeps all values',
  parsedSame.fields.every((field, index) => {
    const other = parsedSource.fields[index];
    return field.name === other.name && field.section === other.section && Math.abs(field.value - other.value) < 1e-9;
  }),
);
const comments = sourceText.split(/\r?\n/).filter((line) => line.trim().startsWith('//'));
check('SVM export keeps header', exportedSame.includes('VehicleClassSetting="BMW_M4_LMGT3 GT3 WEC2025"'));
check('SVM export keeps every comment line', comments.every((line) => exportedSame.includes(line)));

const editedFields: RawField[] = bmw.rawFields.map((field) => ({ ...field }));
const wing = editedFields.find((field) => field.section === 'REARWING' && field.name === 'RWSetting');
check('SVM has REARWING/RWSetting', Boolean(wing));
if (wing) wing.value += 2;
const editedText = buildSvm(bmw.svmMeta!, editedFields);
const parsedEdited = parseSvm(editedText);
const editedWing = parsedEdited.fields.find((field) => field.section === 'REARWING' && field.name === 'RWSetting');
check('SVM edit changes only the edited field', Boolean(wing && editedWing && editedWing.value === wing.value), `${editedWing?.value}`);
check('SVM edit keeps other fields', parsedEdited.fields.filter((f) => f.section !== 'REARWING').length === parsedSource.fields.filter((f) => f.section !== 'REARWING').length);
const editedWingLine = editedText.split(/\r?\n/).find((line) => /^RWSetting=/.test(line)) ?? '';
check('SVM edit keeps file line format', /^RWSetting=8\/\//.test(editedWingLine), editedWingLine.trim());

// --- import / preflight / solver / purpose ---
const importFile = new File([editedText], 'Spa__BMW M4 Spa test.svm', { type: 'text/plain' });
const imported = await importSetupFile(importFile);
check('SVM import succeeds', imported.ok, imported.ok ? '' : imported.error);
if (imported.ok) {
  check('SVM import resolves car and track', imported.setup.carClass === 'LMGT3' && imported.setup.track === 'Spa' && imported.setup.source.kind === 'svm');
  check('SVM imported setup has params', near(imported.setup.params.rideHeightFront, 50, 0.01));
  const checks = getPreflightChecks(imported.setup);
  check('SVM preflight runs without blocking error', checks.length > 0 && !checks.some((item) => item.severity === 'error' && item.id === 'file'), checks.map((c) => `${c.id}:${c.severity}`).join(','));
}
const syncSetup = setupFromSvmText(exportedSame, 'Spa__SyncTest.svm');
check('setupFromSvmText is synchronous', syncSetup.track === 'Spa' && syncSetup.rawFields.length === parsedSource.fields.length);

const solver = solveIssue('fronts lock under braking', bmw);
check('LMU Quick Fix solver finds fixes', solver.plan.recommendations.length > 0, `${solver.plan.recommendations.length}`);
check('LMU Quick Fix uses kPa wording', solver.tips.every((tip) => !tip.detail.includes('0.2 psi at a time')), solver.tips.map((t) => t.title).join(','));
const qual = analyzePurpose('qualifying');
check('Qualifying purpose exists', qual.tags.includes('qualifying') && qual.matched);
const qualApply = solveIssue('fronts lock under braking', { ...bmw, brief: { ...bmw.brief, purpose: 'qualifying' } });
check('Qualifying purpose applies to Quick Fix', qualApply.purpose.tags.includes('qualifying'));

// --- auto drop preview and track guess ---
const preview = previewDroppedLmuSetup({ fileName: 'Spa__Test.svm', bytes: new TextEncoder().encode(sourceText) });
check('LMU drop preview reads car class', preview.error === null && preview.carClass === 'LMGT3' && preview.track === 'Spa');
const folderPreview = previewDroppedLmuSetup({
  fileName: 'my setup.svm',
  relativePath: 'Settings/Spa Endurance/my setup.svm',
  bytes: new TextEncoder().encode(sourceText),
});
check('LMU drop preview reads track from folder', folderPreview.track === 'Spa' && folderPreview.trackKnown);
check('LMU drop rejects non-svm', previewDroppedLmuSetup({ fileName: 'x.sto', bytes: new Uint8Array() }).error !== null);
check('LMU drop track guess from layout folder', trackGuessForLmuDrop('x.svm', 'Settings/Spa Endurance/x.svm').track === 'Spa');
const setupDerived = deriveParams(bmw.rawFields);
check('deriveParams stable under LMU', near(setupDerived.rideHeightRear, bmw.params.rideHeightRear, 0.01));

// --- back to iRacing default ---
setActiveGame('iracing');
check('iRacing mode stays default', !isLmu() && TRACKS.includes('Circuit de Spa-Francorchamps') && TRACKS.length === 44);

if (failures > 0) {
  console.log(`\n${failures} LMU check${failures === 1 ? '' : 's'} failed.`);
  process.exit(1);
}
console.log('\nAll LMU checks passed.');
