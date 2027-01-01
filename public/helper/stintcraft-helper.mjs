#!/usr/bin/env node
/**
 * Stintcraft Auto Drop Helper
 *
 * A small local helper for browsers that cannot write to a folder directly
 * (Firefox, Safari). It listens on 127.0.0.1 only, accepts setup uploads from
 * the Stintcraft Auto Drop page, and writes them into the iRacing setups folder
 * or the Le Mans Ultimate Settings folder.
 */

import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const VERSION = '1.1.0';
const HOST = '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024 * 1024;
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const ALLOWED_ORIGINS = new Set([
  'https://thibautieplayz.github.io',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

let port = Number(process.env.STINTCRAFT_HELPER_PORT || 49321);
let setupsOverride = '';
let lmuSetupsOverride = '';

for (let index = 2; index < process.argv.length; index += 1) {
  const arg = process.argv[index];
  const next = process.argv[index + 1];
  if (arg === '--setups' && next) {
    setupsOverride = next;
    index += 1;
  } else if (arg === '--lmu-setups' && next) {
    lmuSetupsOverride = next;
    index += 1;
  } else if (arg === '--port' && next) {
    port = Number(next);
    index += 1;
  } else if (arg === '--allow-origin' && next) {
    ALLOWED_ORIGINS.add(next.replace(/\/+$/, ''));
    index += 1;
  } else if (arg === '--help' || arg === '-h') {
    console.log('Usage: node stintcraft-helper.mjs [--setups "D:\\path\\to\\iRacing\\setups"] [--lmu-setups "D:\\path\\to\\UserData\\player\\Settings"] [--port 49321]');
    console.log('You can also put the folder paths in setups-path.txt and lmu-setups-path.txt next to this script.');
    process.exit(0);
  }
}

function normalizeOrigin(value) {
  return String(value ?? '').replace(/\/+$/, '');
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return ALLOWED_ORIGINS.has(normalizeOrigin(origin));
}

async function isDirectory(target) {
  try {
    const stat = await fs.stat(target);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

async function resolveSetupsPath() {
  if (setupsOverride) return path.resolve(setupsOverride);
  const fromEnv = process.env.STINTCRAFT_SETUPS_PATH;
  if (fromEnv && fromEnv.trim()) return path.resolve(fromEnv.trim().replace(/^"|"$/g, ''));

  try {
    const raw = await fs.readFile(path.join(SCRIPT_DIR, 'setups-path.txt'), 'utf8');
    const clean = raw.trim().replace(/^"|"$/g, '');
    if (clean) return path.resolve(clean);
  } catch {
    // No setups-path.txt file. Use the common iRacing locations instead.
  }

  const home = os.homedir();
  const candidates = [];
  const addCandidate = (value) => {
    if (!value) return;
    const full = path.join(value, 'Documents', 'iRacing', 'setups');
    if (!candidates.includes(full)) candidates.push(full);
  };

  addCandidate(home);
  addCandidate(process.env.OneDrive);
  addCandidate(process.env.OneDriveConsumer);
  addCandidate(process.env.OneDriveCommercial);
  addCandidate(path.join(home, 'OneDrive'));
  addCandidate(path.join(home, 'OneDrive - Personal'));

  for (const candidate of candidates) {
    if (await isDirectory(candidate)) return candidate;
  }
  return path.join(home, 'Documents', 'iRacing', 'setups');
}

async function readSteamLibraries() {
  const home = os.homedir();
  const steamRoots = [
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Steam') : '',
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Steam') : '',
    'C:\\Steam',
    'C:\\SteamLibrary',
    'D:\\SteamLibrary',
    'D:\\Steam',
    'E:\\SteamLibrary',
    'E:\\Steam',
    path.join(home, '.steam', 'steam'),
    path.join(home, '.local', 'share', 'Steam'),
  ].filter(Boolean);
  const libraries = [];
  for (const root of steamRoots) {
    if (!libraries.includes(root)) libraries.push(root);
    try {
      const text = await fs.readFile(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8');
      for (const match of text.matchAll(/"path"\s+"([^"]+)"/g)) {
        const lib = match[1].replace(/\\\\/g, '\\');
        if (lib && !libraries.includes(lib)) libraries.push(lib);
      }
    } catch {
      // This Steam root has no readable library list.
    }
  }
  return libraries;
}

async function resolveLmuSetupsPath() {
  if (lmuSetupsOverride) return path.resolve(lmuSetupsOverride);
  const fromEnv = process.env.STINTCRAFT_LMU_SETUPS_PATH;
  if (fromEnv && fromEnv.trim()) return path.resolve(fromEnv.trim().replace(/^"|"$/g, ''));
  try {
    const raw = await fs.readFile(path.join(SCRIPT_DIR, 'lmu-setups-path.txt'), 'utf8');
    const clean = raw.trim().replace(/^"|"$/g, '');
    if (clean) return path.resolve(clean);
  } catch {
    // No lmu-setups-path.txt file. Auto-detect the Steam install below.
  }
  const libraries = await readSteamLibraries();
  for (const library of libraries) {
    const candidate = path.join(
      library,
      'steamapps',
      'common',
      'Le Mans Ultimate',
      'UserData',
      'player',
      'Settings',
    );
    if (await isDirectory(candidate)) return candidate;
  }
  const fallbackRoot = libraries[0] || 'C:\\Program Files (x86)\\Steam';
  return path.join(
    fallbackRoot,
    'steamapps',
    'common',
    'Le Mans Ultimate',
    'UserData',
    'player',
    'Settings',
  );
}

/** Track name candidates for existing LMU Settings folders (kept short on purpose). */
const LMU_TRACK_ALIASES = {
  spa: ['Spa', 'Spa-Francorchamps', 'Circuit de Spa-Francorchamps', 'Spa WEC', 'Spa ELMS', 'Spa Endurance'],
  lemans: ['Le Mans', 'Circuit de la Sarthe', 'Circuit des 24 Heures du Mans', 'La Sarthe', '24 Heures du Mans'],
  'lemansmulsanne': ['Le Mans Mulsanne', 'Mulsanne', 'Le Mans'],
  monza: ['Monza', 'Autodromo Nazionale Monza'],
  monzagrande: ['Monza Grande'],
  cota: ['COTA', 'Circuit of the Americas'],
  barcelona: ['Barcelona', 'Circuit de Barcelona-Catalunya', 'Catalunya'],
  interlagos: ['Interlagos', 'Autodromo Jose Carlos Pace', 'Sao Paulo'],
  portimao: ['Portimao', 'Autodromo do Algarve', 'Algarve'],
  qatar: ['Qatar', 'Lusail', 'Losail'],
  fuji: ['Fuji', 'Fuji Speedway'],
  imola: ['Imola', 'Autodromo Enzo e Dino Ferrari'],
  'lagunaseca': ['Laguna Seca', 'WeatherTech Raceway Laguna Seca'],
  'longbeach': ['Long Beach'],
  'paulricard': ['Paul Ricard', 'Circuit Paul Ricard'],
  'paulricard1a': ['Paul Ricard 1A', 'Paul Ricard 1A V2', 'Paul Ricard 1A V2 Short'],
  'roadatlanta': ['Road Atlanta'],
  sebring: ['Sebring', 'Sebring International Raceway'],
  silverstone: ['Silverstone', 'Silverstone Circuit'],
  'watkinsglen': ['Watkins Glen', 'Watkins Glen International'],
  daytona: ['Daytona', 'Daytona International Speedway'],
  indianapolis: ['Indianapolis', 'Indianapolis Motor Speedway'],
  bahrain: ['Bahrain', 'Bahrain International Circuit'],
};

function normalizeKey(value) {
  return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function lmuTrackCandidates(track) {
  const key = normalizeKey(track);
  return LMU_TRACK_ALIASES[key] || [track];
}

function safeTrackFolder(track) {
  const clean = String(track ?? '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
  return clean || 'Track';
}

// ---- Folder matching (kept in sync with the Auto Drop web page) ----

const STOP_WORDS = new Set([
  'the',
  'of',
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'circuit',
  'raceway',
  'speedway',
  'international',
  'autodromo',
  'nazionale',
  'park',
  'road',
  'course',
  'full',
  'gp',
  'grand',
  'prix',
  'motorsport',
]);

function normalizeFolderName(name) {
  return String(name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function nameTokens(name) {
  return String(name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function scoreFolderName(folderName, candidates) {
  const folder = normalizeFolderName(folderName);
  if (!folder) return 0;
  const folderTokens = nameTokens(folderName);
  let best = 0;
  for (const candidate of candidates) {
    const clean = normalizeFolderName(candidate);
    if (!clean) continue;
    if (clean === folder) {
      best = Math.max(best, 100);
      continue;
    }
    if (folder.length >= 3 && clean.includes(folder)) {
      best = Math.max(best, 60 + Math.min(10, folder.length));
      continue;
    }
    if (clean.length >= 5 && folder.includes(clean)) {
      best = Math.max(best, 60 + Math.min(10, clean.length));
      continue;
    }
    const candidateTokens = nameTokens(candidate);
    let matches = 0;
    for (const token of candidateTokens) {
      if (folderTokens.includes(token) || (token.length >= 4 && folder.includes(token))) matches += 1;
    }
    if (matches > 0) best = Math.max(best, 20 * matches);
  }
  return best;
}

function bestFolderMatch(folders, candidates) {
  let best = null;
  let bestScore = 0;
  for (const folder of folders) {
    const score = scoreFolderName(folder, candidates);
    if (score > bestScore || (score === bestScore && score > 0 && best && folder.length < best.length)) {
      best = folder;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : null;
}

function folderNameFromName(name, fallback) {
  const clean = normalizeFolderName(name);
  return clean || fallback;
}

function carPathKey(carPath) {
  return String(carPath ?? '')
    .trim()
    .replace(/^cars[\\/]+/i, '')
    .replace(/\.sto$/i, '');
}

function validSegment(value) {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!clean || clean === '.' || clean === '..') return null;
  if (/[\\/]/.test(clean) || /[\0<>:"|?*]/.test(clean)) return null;
  if (clean.length > 180) return null;
  return clean;
}

async function listFolders(target) {
  try {
    const entries = await fs.readdir(target, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

function insideRoot(root, target) {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

// ---- HTTP helpers ----

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', normalizeOrigin(origin));
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, status, payload) {
  const text = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', Buffer.byteLength(text));
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) reject(new Error('The upload is too large.'));
      else resolve(Buffer.concat(chunks));
    });
    req.on('error', reject);
  });
}

function failItem(fileName, track, error) {
  return {
    fileName: typeof fileName === 'string' ? fileName : 'setup.sto',
    carName: '',
    track: typeof track === 'string' && track ? track : 'Not recognized',
    carFolder: '',
    trackFolder: '',
    relativePath: '',
    status: 'failed',
    error,
  };
}

async function writeEntries(rawEntries) {
  const setupsRoot = path.resolve(await resolveSetupsPath());
  await fs.mkdir(setupsRoot, { recursive: true });
  const rootName = path.basename(setupsRoot) || 'setups';
  const entries = Array.isArray(rawEntries) ? rawEntries : [];
  const items = [];
  let carFolders = await listFolders(setupsRoot);
  const trackFoldersByCar = new Map();

  for (const raw of entries) {
    const entry = raw && typeof raw === 'object' ? raw : {};
    const fileName = entry.fileName;
    const track = typeof entry.track === 'string' ? entry.track.trim() : '';
    try {
      if (typeof fileName !== 'string' || path.basename(fileName) !== fileName) {
        items.push(failItem(fileName, track, 'Invalid setup file name.'));
        continue;
      }
      if (!/\.sto$/i.test(fileName)) {
        items.push(failItem(fileName, track, 'Not a .sto setup file.'));
        continue;
      }
      if (!validSegment(fileName)) {
        items.push(failItem(fileName, track, 'The setup file name has characters Windows cannot use.'));
        continue;
      }
      if (!track) {
        items.push(failItem(fileName, track, 'Track not recognized. Choose a track for this file first.'));
        continue;
      }
      if (typeof entry.dataBase64 !== 'string' || !entry.dataBase64) {
        items.push(failItem(fileName, track, 'The setup file is empty.'));
        continue;
      }

      const bytes = Buffer.from(entry.dataBase64, 'base64');
      if (!bytes.length) {
        items.push(failItem(fileName, track, 'The setup file is empty.'));
        continue;
      }

      const carPath = typeof entry.carPath === 'string' ? entry.carPath : '';
      const carName = typeof entry.carName === 'string' ? entry.carName : '';
      const carKey = carPathKey(carPath);
      const matchedCar = bestFolderMatch(carFolders, [carName, carPath, carKey].filter(Boolean));
      const carFolder = matchedCar ?? folderNameFromName(carKey || carName || 'car', 'car');
      if (!validSegment(carFolder)) {
        items.push(failItem(fileName, track, 'The car folder name is not valid.'));
        continue;
      }
      const carDir = path.join(setupsRoot, carFolder);
      if (!insideRoot(setupsRoot, carDir)) {
        items.push(failItem(fileName, track, 'The car folder path is not valid.'));
        continue;
      }
      if (!matchedCar && !carFolders.includes(carFolder)) carFolders.push(carFolder);
      await fs.mkdir(carDir, { recursive: true });

      let trackFolders = trackFoldersByCar.get(carFolder.toLowerCase());
      if (!trackFolders) {
        trackFolders = await listFolders(carDir);
        trackFoldersByCar.set(carFolder.toLowerCase(), trackFolders);
      }
      const baseName = fileName.replace(/\.[^.]+$/, '');
      const matchedTrack = bestFolderMatch(trackFolders, [track, baseName].filter(Boolean));
      const trackFolder = matchedTrack ?? folderNameFromName(track, 'track');
      if (!validSegment(trackFolder)) {
        items.push(failItem(fileName, track, 'The track folder name is not valid.'));
        continue;
      }
      const trackDir = path.join(carDir, trackFolder);
      if (!insideRoot(setupsRoot, trackDir)) {
        items.push(failItem(fileName, track, 'The track folder path is not valid.'));
        continue;
      }
      if (!matchedTrack && !trackFolders.includes(trackFolder)) trackFolders.push(trackFolder);
      await fs.mkdir(trackDir, { recursive: true });

      const target = path.join(trackDir, fileName);
      if (!insideRoot(setupsRoot, target)) {
        items.push(failItem(fileName, track, 'The setup path is not valid.'));
        continue;
      }
      let replaced = false;
      try {
        await fs.stat(target);
        replaced = true;
      } catch {
        replaced = false;
      }
      await fs.writeFile(target, bytes);
      items.push({
        fileName,
        carName,
        track,
        carFolder,
        trackFolder,
        relativePath: `${carFolder}/${trackFolder}/${fileName}`,
        status: replaced ? 'replaced' : 'saved',
        error: null,
      });
    } catch (error) {
      items.push(
        failItem(
          fileName,
          track,
          error instanceof Error ? error.message : 'The setup could not be written.',
        ),
      );
    }
  }

  const saved = items.filter((item) => item.status === 'saved').length;
  const replaced = items.filter((item) => item.status === 'replaced').length;
  const failed = items.filter((item) => item.status === 'failed').length;
  return { rootName, setupsPath: setupsRoot, items, saved, replaced, failed };
}

async function writeLmuEntries(rawEntries) {
  const setupsRoot = path.resolve(await resolveLmuSetupsPath());
  await fs.mkdir(setupsRoot, { recursive: true });
  const rootName = 'Settings';
  const entries = Array.isArray(rawEntries) ? rawEntries : [];
  const items = [];
  let trackFolders = await listFolders(setupsRoot);

  for (const raw of entries) {
    const entry = raw && typeof raw === 'object' ? raw : {};
    const fileName = entry.fileName;
    const track = typeof entry.track === 'string' ? entry.track.trim() : '';
    const fail = (error) => ({
      fileName: typeof fileName === 'string' ? fileName : 'setup.svm',
      carName: typeof entry.carName === 'string' ? entry.carName : '',
      track: track || 'Not recognized',
      carFolder: '',
      trackFolder: '',
      relativePath: '',
      status: 'failed',
      error,
    });
    try {
      if (typeof fileName !== 'string' || path.basename(fileName) !== fileName || !validSegment(fileName)) {
        items.push(fail('The setup file name is not valid.'));
        continue;
      }
      if (!/\.svm$/i.test(fileName)) {
        items.push(fail('Not a .svm setup file.'));
        continue;
      }
      if (!track) {
        items.push(fail('Track not recognized. Choose a track for this file first.'));
        continue;
      }
      if (typeof entry.dataBase64 !== 'string' || !entry.dataBase64) {
        items.push(fail('The setup file is empty.'));
        continue;
      }
      const bytes = Buffer.from(entry.dataBase64, 'base64');
      if (!bytes.length) {
        items.push(fail('The setup file is empty.'));
        continue;
      }
      const candidates = lmuTrackCandidates(track);
      const matchedTrack = bestFolderMatch(trackFolders, candidates);
      const trackFolder = matchedTrack ?? safeTrackFolder(candidates[0] || track);
      if (!validSegment(trackFolder)) {
        items.push(fail('The track folder name is not valid.'));
        continue;
      }
      const trackDir = path.join(setupsRoot, trackFolder);
      if (!insideRoot(setupsRoot, trackDir)) {
        items.push(fail('The track folder path is not valid.'));
        continue;
      }
      if (!matchedTrack && !trackFolders.includes(trackFolder)) trackFolders.push(trackFolder);
      await fs.mkdir(trackDir, { recursive: true });

      const target = path.join(trackDir, fileName);
      if (!insideRoot(setupsRoot, target)) {
        items.push(fail('The setup path is not valid.'));
        continue;
      }
      let replaced = false;
      try {
        await fs.stat(target);
        replaced = true;
      } catch {
        replaced = false;
      }
      await fs.writeFile(target, bytes);
      items.push({
        fileName,
        carName: typeof entry.carName === 'string' ? entry.carName : '',
        track,
        carFolder: '',
        trackFolder,
        relativePath: `${trackFolder}/${fileName}`,
        status: replaced ? 'replaced' : 'saved',
        error: null,
      });
    } catch (error) {
      items.push(fail(error instanceof Error ? error.message : 'The setup could not be written.'));
    }
  }

  const saved = items.filter((item) => item.status === 'saved').length;
  const replaced = items.filter((item) => item.status === 'replaced').length;
  const failed = items.filter((item) => item.status === 'failed').length;
  return { rootName, setupsPath: setupsRoot, items, saved, replaced, failed };
}

function originBlocked(req) {
  const origin = req.headers.origin;
  return Boolean(origin) && !isAllowedOrigin(origin);
}

const server = createServer(async (req, res) => {
  setCors(req, res);
  const url = new URL(req.url ?? '/', `http://${HOST}:${port}`);

  if (req.method === 'OPTIONS') {
    if (originBlocked(req)) {
      res.statusCode = 403;
      res.end();
      return;
    }
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET' && url.pathname === '/ping') {
    const setupsPath = await resolveSetupsPath();
    const lmuSetupsPath = await resolveLmuSetupsPath();
    sendJson(res, 200, {
      ok: true,
      helper: 'Stintcraft Auto Drop Helper',
      version: VERSION,
      setupsPath,
      setupsExists: await isDirectory(setupsPath),
      lmuSetupsPath,
      lmuSetupsExists: await isDirectory(lmuSetupsPath),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/post') {
    if (originBlocked(req)) {
      sendJson(res, 403, { error: 'This page is not allowed to use the helper.' });
      return;
    }
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw.toString('utf8'));
      const result =
        payload?.game === 'lmu'
          ? await writeLmuEntries(payload?.entries)
          : await writeEntries(payload?.entries);
      if (result.saved + result.replaced > 0) {
        console.log(
          `[Auto Drop] Posted ${result.saved + result.replaced} setup${result.saved + result.replaced === 1 ? '' : 's'} to ${result.setupsPath}`,
        );
      }
      sendJson(res, 200, result);
    } catch (error) {
      sendJson(res, 400, {
        error: error instanceof Error ? error.message : 'The setup upload could not be read.',
      });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found.' });
});

server.on('error', (error) => {
  if (error && error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Is the helper already running?`);
  } else {
    console.error('The helper could not start:', error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});

const initialSetupsPath = await resolveSetupsPath();
const initialLmuSetupsPath = await resolveLmuSetupsPath();
server.listen(port, HOST, () => {
  console.log(`Stintcraft Auto Drop Helper ${VERSION}`);
  console.log(`Running at http://127.0.0.1:${port}`);
  console.log(`iRacing setups folder: ${initialSetupsPath}`);
  console.log(`LMU Settings folder: ${initialLmuSetupsPath}`);
  console.log('Keep this window open while you use Auto Drop. Press Ctrl+C to stop.');
});
