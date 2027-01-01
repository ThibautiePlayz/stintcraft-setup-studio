export interface LmuCarInfo {
  name: string;
  carClass: string;
  vehicleClass: string;
  aliases: string[];
  bopId?: string;
}

export interface LmuTrackInfo {
  name: string;
  aliases: string[];
  folder: string;
}

/** LMU cars (V1.5.0.2 BoP classes plus LMP2, LMP3 and GTE). */
export const LMU_CAR_CATALOG: Record<string, LmuCarInfo> = {
  // LMGT3
  lmu_aston_vantage_lmgt3: {
    name: 'Aston Martin Vantage AMR LMGT3',
    carClass: 'LMGT3',
    vehicleClass: 'Aston_Martin_Vantage_AMR_LMGT3',
    aliases: ['astonmartinvantageamrlmgt3', 'astonmartinlmgt3', 'vantageamrlmgt3', 'vantagegt3'],
    bopId: 'Aston Martin Vantage AMR LMGT3',
  },
  lmu_bmw_m4_lmgt3: {
    name: 'BMW M4 LMGT3',
    carClass: 'LMGT3',
    vehicleClass: 'BMW_M4_LMGT3 GT3 WEC2025',
    aliases: ['bmwm4lmgt3', 'bmwm4gt3', 'bmwm4'],
    bopId: 'BMW M4 LMGT3',
  },
  lmu_corvette_z06_lmgt3: {
    name: 'Corvette Z06 LMGT3.R',
    carClass: 'LMGT3',
    vehicleClass: 'Corvette_Z06_LMGT3',
    aliases: ['corvettez06lmgt3', 'corvettez06', 'corvette'],
    bopId: 'Corvette Z06 LMGT3.R',
  },
  lmu_ferrari_296_lmgt3: {
    name: 'Ferrari 296 LMGT3',
    carClass: 'LMGT3',
    vehicleClass: 'Ferrari_296_LMGT3',
    aliases: ['ferrari296lmgt3', 'ferrari296', '296lmgt3'],
    bopId: 'Ferrari 296 LMGT3',
  },
  lmu_ford_mustang_lmgt3: {
    name: 'Ford Mustang LMGT3',
    carClass: 'LMGT3',
    vehicleClass: 'Ford_Mustang_LMGT3',
    aliases: ['fordmustanglmgt3', 'mustanglmgt3', 'fordmustang'],
    bopId: 'Ford Mustang LMGT3',
  },
  lmu_lamborghini_huracan_lmgt3: {
    name: 'Lamborghini Huracán LMGT3 Evo2',
    carClass: 'LMGT3',
    vehicleClass: 'Lamborghini_Huracan_LMGT3_Evo2',
    aliases: ['lamborghinihuracanlmgt3', 'huracanlmgt3', 'huracanevo2', 'lamborghinihuracan'],
    bopId: 'Lamborghini Huracan LMGT3 Evo2',
  },
  lmu_lexus_rcf_lmgt3: {
    name: 'Lexus RC F LMGT3',
    carClass: 'LMGT3',
    vehicleClass: 'Lexus_RCF_LMGT3',
    aliases: ['lexusrcflmgt3', 'lexusrcf', 'lexus'],
    bopId: 'Lexus RC F LMGT3',
  },
  lmu_mclaren_720s_lmgt3: {
    name: 'McLaren 720S LMGT3 Evo',
    carClass: 'LMGT3',
    vehicleClass: 'GT3 McLaren_720S_LMGT3_Evo WEC2025',
    aliases: ['mclaren720slmgt3', 'mclaren720s', '720sevo', 'mclaren720sgt3'],
    bopId: 'McLaren 720S LMGT3 Evo',
  },
  lmu_mercedes_amg_lmgt3: {
    name: 'Mercedes-AMG LMGT3',
    carClass: 'LMGT3',
    vehicleClass: 'Mercedes_AMG_LMGT3',
    aliases: ['mercedesamglmgt3', 'mercedeslmgt3', 'amglmgt3', 'mercedesamg'],
    bopId: 'Mercedes-AMG LMGT3',
  },
  lmu_porsche_911_gt3_r: {
    name: 'Porsche 911 GT3 R LMGT3',
    carClass: 'LMGT3',
    vehicleClass: 'Porsche_911_GT3_R_LMGT3',
    aliases: ['porsche911gt3rlmgt3', 'porsche911gt3r', 'porsche991gt3r', 'porschelmgt3'],
    bopId: 'Porsche 911 GT3 R LMGT3',
  },
  // Hypercars
  lmu_alpine_a424: {
    name: 'Alpine A424',
    carClass: 'Hypercar',
    vehicleClass: 'Alpine_A424 Hypercar WEC2025',
    aliases: ['alpine a424', 'alpine'],
    bopId: 'Alpine A424',
  },
  lmu_aston_valkyrie: {
    name: 'Aston Martin Valkyrie AMR-LMH',
    carClass: 'Hypercar',
    vehicleClass: 'Aston_Martin_Valkyrie Hypercar WEC2025',
    aliases: ['astonmartinvalkyrie', 'valkyrie'],
    bopId: 'Aston Martin Valkyrie',
  },
  lmu_bmw_m_hybrid_v8: {
    name: 'BMW M Hybrid V8',
    carClass: 'Hypercar',
    vehicleClass: 'BMW_M_Hybrid Hypercar WEC2025',
    aliases: ['bmwmhybridv8', 'bmwmhybrid', 'bmwhypercar'],
    bopId: 'BMW M Hybrid V8',
  },
  lmu_cadillac_vseries_r: {
    name: 'Cadillac V-Series.R',
    carClass: 'Hypercar',
    vehicleClass: 'Cadillac_VSeriesR Hypercar WEC2025',
    aliases: ['cadillacvseriesr', 'cadillacvseries', 'cadillac'],
    bopId: 'Cadillac V-Series.R',
  },
  lmu_ferrari_499p: {
    name: 'Ferrari 499P',
    carClass: 'Hypercar',
    vehicleClass: 'Ferrari_499P Hypercar WEC2025',
    aliases: ['ferrari499p', '499p'],
    bopId: 'Ferrari 499P',
  },
  lmu_genesis_gmr001: {
    name: 'Genesis GMR-001',
    carClass: 'Hypercar',
    vehicleClass: 'Genesis_GMR001 Hypercar WEC2025',
    aliases: ['genesisgmr001', 'gmr001', 'genesis'],
    bopId: 'Genesis GMR-001',
  },
  lmu_glickenhaus_scg007: {
    name: 'Glickenhaus SCG 007',
    carClass: 'Hypercar',
    vehicleClass: 'Glickenhaus_SCG007 Hypercar WEC2025',
    aliases: ['glickenhausscg007', 'scg007', 'glickenhaus'],
    bopId: 'Glickenhaus SCG 007',
  },
  lmu_isotta_tipo6: {
    name: 'Isotta Fraschini Tipo 6',
    carClass: 'Hypercar',
    vehicleClass: 'Isotta_Tipo6 Hypercar WEC2025',
    aliases: ['isottatipo6', 'isottafraschini', 'isotta'],
    bopId: 'Isotta Tipo 6',
  },
  lmu_lamborghini_sc63: {
    name: 'Lamborghini SC63',
    carClass: 'Hypercar',
    vehicleClass: 'Lamborghini_SC63 Hypercar WEC2025',
    aliases: ['lamborghinisc63', 'sc63'],
    bopId: 'Lamborghini SC63',
  },
  lmu_peugeot_9x8: {
    name: 'Peugeot 9X8',
    carClass: 'Hypercar',
    vehicleClass: 'Peugeot_9X8 Hypercar WEC2025',
    aliases: ['peugeot9x8', '9x8'],
    bopId: 'Peugeot 9X8',
  },
  lmu_peugeot_9x8_evo: {
    name: 'Peugeot 9X8 Evo',
    carClass: 'Hypercar',
    vehicleClass: 'Peugeot_9X8_Evo Hypercar WEC2025',
    aliases: ['peugeot9x8evo', '9x8evo'],
    bopId: 'Peugeot 9X8 Evo',
  },
  lmu_porsche_963: {
    name: 'Porsche 963',
    carClass: 'Hypercar',
    vehicleClass: 'Porsche_963 Hypercar WEC2025',
    aliases: ['porsche963'],
    bopId: 'Porsche 963',
  },
  lmu_toyota_gr010: {
    name: 'Toyota GR010',
    carClass: 'Hypercar',
    vehicleClass: 'Toyota_GR010 Hypercar WEC2025',
    aliases: ['toyotagr010', 'gr010'],
    bopId: 'Toyota GR010',
  },
  lmu_vanwall_vandervell_680: {
    name: 'Vanwall Vandervell 680',
    carClass: 'Hypercar',
    vehicleClass: 'Vanwall_Vandervell680 Hypercar WEC2025',
    aliases: ['vanwallvandervell680', 'vandervell', 'vanwall'],
    bopId: 'Vanwall Vandervell 680',
  },
  // LMP2
  lmu_oreca_07_elms: {
    name: 'Oreca 07 (ELMS)',
    carClass: 'LMP2',
    vehicleClass: 'Oreca_07_ELMS LMP2 ELMS2025',
    aliases: ['oreca07elms', 'oreca07elms2025'],
  },
  lmu_oreca_07_wec: {
    name: 'Oreca 07 (WEC)',
    carClass: 'LMP2',
    vehicleClass: 'Oreca_07_WEC LMP2 WEC2025',
    aliases: ['oreca07wec', 'oreca07', 'oreca'],
  },
  // LMP3
  lmu_adess_ad25: {
    name: 'ADESS AD25',
    carClass: 'LMP3',
    vehicleClass: 'ELMS2025 LMP3 ADESS_AD25',
    aliases: ['adessad25', 'adess'],
  },
  lmu_duqueine_d09: {
    name: 'Duqueine D09',
    carClass: 'LMP3',
    vehicleClass: 'ELMS2025 LMP3 Duqueine_D09',
    aliases: ['duqueined09', 'duqueine'],
  },
  lmu_ginetta_g61_ltp325: {
    name: 'Ginetta G61-LT-P325-Evo',
    carClass: 'LMP3',
    vehicleClass: 'ELMS2025 LMP3 Ginetta_G61_LTP325',
    aliases: ['ginettag61', 'g61ltp325', 'ginetta'],
  },
  lmu_ligier_jsp325: {
    name: 'Ligier JS P325',
    carClass: 'LMP3',
    vehicleClass: 'ELMS2025 LMP3 Ligier_JS_P325',
    aliases: ['ligierjsp325', 'jsp325', 'ligier'],
  },
  // GTE
  lmu_aston_vantage_gte: {
    name: 'Aston Martin Vantage AMR GTE',
    carClass: 'LMGTE',
    vehicleClass: 'Aston_Martin_Vantage_AMR GTE',
    aliases: ['astonmartinvantagegte', 'vantagegte'],
  },
  lmu_corvette_c8r_gte: {
    name: 'Corvette C8.R GTE',
    carClass: 'LMGTE',
    vehicleClass: 'Corvette_C8R GTE',
    aliases: ['corvettec8r', 'c8r'],
  },
  lmu_ferrari_488_gte: {
    name: 'Ferrari 488 GTE Evo',
    carClass: 'LMGTE',
    vehicleClass: 'Ferrari_488_GTE_Evo GTE',
    aliases: ['ferrari488gte', '488gte'],
  },
  lmu_porsche_911_rsr: {
    name: 'Porsche 911 RSR-19',
    carClass: 'LMGTE',
    vehicleClass: 'Porsche_911_RSR19 GTE',
    aliases: ['porsche911rsr', 'rsr19'],
  },
};

/** LMU tracks, with layouts from the V1.5.0.2 BoP PDF as aliases. */
export const LMU_TRACKS: LmuTrackInfo[] = [
  { name: 'Bahrain', folder: 'Bahrain', aliases: ['bahrain', 'bahraininternational', 'bahrainwec', 'bahrainendurance', 'bahrainouter', 'bahrainpaddock', 'sakhir'] },
  { name: 'Barcelona', folder: 'Barcelona', aliases: ['barcelona', 'catalunya', 'circuitdebarcelonacatalunya'] },
  { name: 'COTA', folder: 'COTA', aliases: ['cota', 'circuitoftheamericas', 'americas'] },
  { name: 'Daytona', folder: 'Daytona', aliases: ['daytona', 'daytonainternationalspeedway', 'daytonaroadcourse'] },
  { name: 'Fuji', folder: 'Fuji', aliases: ['fuji', 'fujispeedway', 'fujiwec', 'fujiclassic'] },
  { name: 'Imola', folder: 'Imola', aliases: ['imola', 'imolawec', 'imolaelms', 'autodromoenzoedinoferrari'] },
  { name: 'Indianapolis', folder: 'Indianapolis', aliases: ['indianapolis', 'indy', 'indianapolismotorspeedway', 'brickyard'] },
  { name: 'Interlagos', folder: 'Interlagos', aliases: ['interlagos', 'josecarlospace', 'autodromojosecarlospace', 'saopaulo'] },
  { name: 'Laguna Seca', folder: 'Laguna Seca', aliases: ['lagunaseca', 'weathertechracewaylagunaseca', 'weathertechraceway'] },
  { name: 'Le Mans', folder: 'Le Mans', aliases: ['lemans', 'sarthe', 'circuitdes24heuresdumans', '24heuresdumans', '24hoursoflemans', 'lacircuitsarthe'] },
  { name: 'Le Mans Mulsanne', folder: 'Le Mans Mulsanne', aliases: ['lemansmulsanne', 'mulsanne', 'mulsannelayout'] },
  { name: 'Long Beach', folder: 'Long Beach', aliases: ['longbeach', 'longbeachstreetcircuit'] },
  { name: 'Monza', folder: 'Monza', aliases: ['monza', 'monzawec', 'monzaelms', 'autodromonazionalemonza'] },
  { name: 'Monza Grande', folder: 'Monza Grande', aliases: ['monzagrande', 'monzagrandelayout', 'monzagrandeoval'] },
  { name: 'Paul Ricard', folder: 'Paul Ricard', aliases: ['paulricard', 'ricard', 'paulricardelms', 'paulricard3a', 'circuitpaulricard'] },
  { name: 'Paul Ricard 1A', folder: 'Paul Ricard 1A', aliases: ['paulricard1a', 'paulricard1av2', 'paulricard1av2short', 'ricard1a'] },
  { name: 'Portimao', folder: 'Portimao', aliases: ['portimao', 'algarve', 'portimaowec', 'portimaoelms', 'autodromodoalgarve'] },
  { name: 'Qatar', folder: 'Qatar', aliases: ['qatar', 'lusail', 'qatarwec', 'qatarshort', 'losail'] },
  { name: 'Road Atlanta', folder: 'Road Atlanta', aliases: ['roadatlanta', 'petitlenmans'] },
  { name: 'Sebring', folder: 'Sebring', aliases: ['sebring', 'sebringwec', 'sebringschool', 'sebringinternationalraceway'] },
  { name: 'Silverstone', folder: 'Silverstone', aliases: ['silverstone', 'silverstonewec', 'silverstoneelms', 'silverstoneinternational', 'silverstonenational'] },
  { name: 'Spa', folder: 'Spa', aliases: ['spa', 'spafrancorchamps', 'francorchamps', 'spawec', 'spaelms', 'spaendurance', 'circuitdespafrancorchamps'] },
  { name: 'Watkins Glen', folder: 'Watkins Glen', aliases: ['watkinsglen', 'watkinsgleninternational', 'watkinsglenshort', 'glen'] },
];

/** Track layouts listed in the BoP PDF, mapped back to their track group. */
export const LMU_TRACK_LAYOUTS: Record<string, string[]> = {
  Bahrain: ['Bahrain WEC', 'Bahrain Endurance', 'Bahrain Outer', 'Bahrain Paddock'],
  Barcelona: [],
  COTA: ['COTA WEC', 'COTA National'],
  Daytona: [],
  Fuji: ['Fuji WEC', 'Fuji Classic'],
  Imola: ['Imola WEC', 'Imola ELMS'],
  Indianapolis: [],
  Interlagos: [],
  'Laguna Seca': [],
  'Le Mans': [],
  'Le Mans Mulsanne': [],
  'Long Beach': [],
  Monza: [],
  'Monza Grande': [],
  'Paul Ricard': ['Paul Ricard ELMS', 'Paul Ricard 3A'],
  'Paul Ricard 1A': ['Paul Ricard 1A V2', 'Paul Ricard 1A V2 Short'],
  Portimao: ['Portimao WEC', 'Portimao ELMS'],
  Qatar: ['Qatar WEC', 'Qatar Short'],
  'Road Atlanta': [],
  Sebring: ['Sebring WEC', 'Sebring School'],
  Silverstone: ['Silverstone WEC', 'Silverstone ELMS', 'Silverstone International', 'Silverstone National'],
  Spa: ['Spa WEC', 'Spa ELMS', 'Spa Endurance'],
  'Watkins Glen': ['Watkins Glen Short'],
};

function compact(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export const LMU_TRACK_NAMES = LMU_TRACKS.map((track) => track.name);

export function resolveLmuTrack(value: string): string | null {
  const needle = compact(value);
  if (!needle) return null;
  let best: { name: string; len: number } | null = null;
  for (const track of LMU_TRACKS) {
    const keys = [track.name, ...track.aliases];
    for (const key of keys) {
      const clean = compact(key);
      if (!clean) continue;
      if (clean === needle) return track.name;
      if (needle.includes(clean) && clean.length >= 3) {
        if (!best || clean.length > best.len) best = { name: track.name, len: clean.length };
      }
    }
  }
  return best?.name ?? null;
}

export function lmuTrackFolder(value: string): string {
  const resolved = resolveLmuTrack(value);
  const track = LMU_TRACKS.find((item) => item.name === resolved);
  return track?.folder ?? (value.trim() || 'Track');
}

/** Names to compare with existing LMU Settings track folders. */
export function lmuTrackCandidates(value: string): string[] {
  const resolved = resolveLmuTrack(value);
  const track = LMU_TRACKS.find((item) => item.name === resolved);
  if (!track) return [value];
  const layouts = LMU_TRACK_LAYOUTS[track.name] ?? [];
  return [...new Set([track.name, track.folder, ...track.aliases, ...layouts])];
}

export function resolveLmuCar(value: string): LmuCarInfo | null {
  const needle = compact(value);
  if (!needle) return null;
  let best: { car: LmuCarInfo; len: number } | null = null;
  for (const car of Object.values(LMU_CAR_CATALOG)) {
    const keys = [car.vehicleClass, car.name, ...car.aliases];
    for (const key of keys) {
      const clean = compact(key);
      if (!clean) continue;
      if (clean === needle) return car;
      if (needle.includes(clean) && clean.length >= 4) {
        if (!best || clean.length > best.len) best = { car, len: clean.length };
      }
    }
  }
  if (best) return best.car;
  // A lower-granularity fallback: match the manufacturer + class words.
  if (/hypercar/i.test(value)) {
    const hit = Object.values(LMU_CAR_CATALOG).find((car) => car.carClass === 'Hypercar' && needle.includes(compact(car.aliases[0].slice(0, 8))));
    if (hit) return hit;
  }
  return null;
}

export function lmuCarById(id: string): LmuCarInfo | null {
  return LMU_CAR_CATALOG[id] ?? null;
}
