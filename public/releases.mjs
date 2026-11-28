// WarLike Music Industry Center — logique métier du catalogue de sorties.
// Tout reste dans le navigateur (localStorage) : rien n'est envoyé à une plateforme de distribution.

export const KEY = 'warlike.releases.v1'; // clé historique conservée : les anciens brouillons restent lisibles
export const SCHEMA = 'warlike.release.v2';
export const TYPES = { single: 'Single', ep: 'EP', album: 'Album' };
export const STATUSES = { draft: 'Brouillon', ready: 'Prêt', scheduled: 'Planifié', released: 'Sorti' };
export const ROLES = ['Artiste principal', 'Featuring', 'Auteur', 'Compositeur', 'Producteur', 'Mixage', 'Mastering', 'Interprète', 'Éditeur'];

const uid = () => globalThis.crypto?.randomUUID?.() ?? 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const str = v => (typeof v === 'string' ? v.trim() : '');
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// ISRC : pays (2 lettres), déclarant (3 caractères), année (2 chiffres), numéro (5 chiffres).
export function normalizeISRC(v) { return str(v).toUpperCase().replace(/[-\s]/g, ''); }
export function isValidISRC(v) { return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(normalizeISRC(v)); }
export function formatISRC(v) { const n = normalizeISRC(v); return isValidISRC(n) ? `${n.slice(0, 2)}-${n.slice(2, 5)}-${n.slice(5, 7)}-${n.slice(7)}` : str(v); }

// UPC-A (12 chiffres) ou EAN-13 (13 chiffres), avec chiffre de contrôle.
export function isValidUPC(v) {
  const d = str(v).replace(/\s/g, '');
  if (!/^\d{12,13}$/.test(d)) return false;
  const digits = [...d].map(Number), check = digits.pop();
  const sum = digits.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function parseDuration(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
  const m = str(v).match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$|^(\d+)$/);
  if (!m) return 0;
  if (m[4]) return Number(m[4]);
  return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
export function formatDuration(s) {
  s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
}

export function splitsTotal(splits = []) { return Math.round(splits.reduce((s, x) => s + (Number(x.share) || 0), 0) * 100) / 100; }
export function totalDuration(r) { return (r.tracks || []).reduce((s, t) => s + (t.duration || 0), 0); }

function cleanTrack(t = {}) { return { id: str(t.id) || uid(), title: str(t.title), isrc: normalizeISRC(t.isrc), duration: parseDuration(t.duration), explicit: !!t.explicit }; }
function cleanCredit(c = {}) { return { name: str(c.name), role: ROLES.includes(c.role) ? c.role : ROLES[0] }; }
function cleanSplit(s = {}) { const share = Number(s.share); return { name: str(s.name), share: Number.isFinite(share) ? Math.max(0, Math.min(100, share)) : 0 }; }

// Crée ou nettoie une sortie. Lève une erreur si les champs obligatoires manquent.
export function createRelease(input = {}, now = new Date()) {
  const title = str(input.title), artist = str(input.artist), date = str(input.date);
  if (!title || !artist) throw Error('Titre et artiste requis');
  if (date && !DATE.test(date)) throw Error('Date invalide');
  const cover = typeof input.cover === 'string' && (input.cover.startsWith('data:image/') || input.cover === '') ? input.cover : '';
  if (cover.length > 450_000) throw Error('Pochette trop lourde (300 Ko maximum)');
  const stamp = now.toISOString();
  return {
    schema: SCHEMA, id: str(input.id) || uid(), title, artist, date,
    type: TYPES[input.type] ? input.type : 'single', genre: str(input.genre), label: str(input.label),
    upc: str(input.upc).replace(/\s/g, ''), cover, notes: str(input.notes),
    status: STATUSES[input.status] ? input.status : 'draft',
    tracks: Array.isArray(input.tracks) ? input.tracks.map(cleanTrack) : [],
    credits: Array.isArray(input.credits) ? input.credits.map(cleanCredit).filter(c => c.name) : [],
    splits: Array.isArray(input.splits) ? input.splits.map(cleanSplit).filter(s => s.name) : [],
    createdAt: str(input.createdAt) || stamp, updatedAt: stamp,
  };
}

// Ancien format v1 (titre, artiste, date) → v2.
export function migrate(item) {
  if (item?.schema === SCHEMA) return item;
  if (item?.schema === 'warlike.release.v1') return { ...createRelease({ ...item, status: 'draft' }), createdAt: item.createdAt || new Date().toISOString() };
  throw Error('Catalogue invalide');
}

export function readReleases(storage) {
  const data = JSON.parse(storage.getItem(KEY) || '[]');
  if (!Array.isArray(data)) throw Error('Catalogue invalide');
  return data.map(migrate);
}
export function writeReleases(storage, items) { storage.setItem(KEY, JSON.stringify(items)); return items; }

export function addRelease(storage, input) {
  const items = readReleases(storage), release = createRelease(input);
  if (items.some(x => x.id === release.id)) throw Error('Identifiant dupliqué');
  writeReleases(storage, [...items, release]); return release;
}
export function updateRelease(storage, id, input) {
  const items = readReleases(storage), i = items.findIndex(x => x.id === id);
  if (i < 0) throw Error('Sortie introuvable');
  const next = createRelease({ ...items[i], ...input, id, createdAt: items[i].createdAt });
  items[i] = next; writeReleases(storage, items); return next;
}
export function removeRelease(storage, id) { writeReleases(storage, readReleases(storage).filter(x => x.id !== id)); }
export function duplicateRelease(storage, id) {
  const src = readReleases(storage).find(x => x.id === id); if (!src) throw Error('Sortie introuvable');
  return addRelease(storage, { ...src, id: '', title: src.title + ' (copie)', status: 'draft', upc: '', tracks: src.tracks.map(t => ({ ...t, id: '', isrc: '' })) });
}

// Liste de contrôle avant de déclarer une sortie « prête ».
export function readiness(r) {
  const tracks = r.tracks || [];
  const checks = [
    { id: 'date', label: 'Date de sortie choisie', ok: DATE.test(r.date || '') },
    { id: 'cover', label: 'Pochette ajoutée', ok: !!r.cover },
    { id: 'tracks', label: r.type === 'album' ? 'Au moins 7 pistes' : r.type === 'ep' ? 'Entre 2 et 7 pistes' : 'Entre 1 et 3 pistes',
      ok: r.type === 'album' ? tracks.length >= 7 : r.type === 'ep' ? tracks.length >= 2 && tracks.length <= 7 : tracks.length >= 1 && tracks.length <= 3 },
    { id: 'titles', label: 'Chaque piste a un titre et une durée', ok: tracks.length > 0 && tracks.every(t => t.title && t.duration > 0) },
    { id: 'isrc', label: 'Chaque piste a un ISRC valide', ok: tracks.length > 0 && tracks.every(t => isValidISRC(t.isrc)) },
    { id: 'upc', label: 'UPC / EAN valide', ok: isValidUPC(r.upc) },
    { id: 'credits', label: 'Au moins un crédit', ok: (r.credits || []).length > 0 },
    { id: 'splits', label: 'Partages de droits = 100 %', ok: splitsTotal(r.splits) === 100 },
  ];
  return { checks, done: checks.filter(c => c.ok).length, total: checks.length, ok: checks.every(c => c.ok) };
}

// Changements de statut autorisés. « Sorti » reste une indication manuelle : le centre ne publie rien.
export function canSetStatus(r, status, today = new Date().toISOString().slice(0, 10)) {
  if (status === 'draft') return { ok: true };
  const ready = readiness(r);
  if (!ready.ok) return { ok: false, reason: `Liste de contrôle incomplète (${ready.done}/${ready.total})` };
  if (status === 'ready') return { ok: true };
  if (status === 'scheduled') return r.date > today ? { ok: true } : { ok: false, reason: 'La date doit être dans le futur' };
  if (status === 'released') return r.date <= today ? { ok: true } : { ok: false, reason: 'La date de sortie n’est pas encore passée' };
  return { ok: false, reason: 'Statut inconnu' };
}

export function daysUntil(date, today = new Date().toISOString().slice(0, 10)) {
  if (!DATE.test(date || '')) return null;
  return Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
}
export function upcoming(items, today) {
  return items.filter(r => r.status !== 'released' && daysUntil(r.date, today) !== null && daysUntil(r.date, today) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function stats(items, today) {
  const by = Object.fromEntries(Object.keys(STATUSES).map(k => [k, items.filter(r => r.status === k).length]));
  return { total: items.length, ...by, tracks: items.reduce((s, r) => s + r.tracks.length, 0), next: upcoming(items, today)[0] || null };
}
export function search(items, { q = '', status = '', type = '' } = {}) {
  const n = q.toLocaleLowerCase('fr').trim();
  return items.filter(r => (!status || r.status === status) && (!type || r.type === type) &&
    (!n || [r.title, r.artist, r.label, r.genre, r.upc, ...r.tracks.map(t => t.title + ' ' + t.isrc)].join(' ').toLocaleLowerCase('fr').includes(n)))
    .sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999') || b.updatedAt.localeCompare(a.updatedAt));
}

// Exports
const csvCell = v => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function toCSV(items) {
  const rows = [['Sortie', 'Artiste', 'Type', 'Date', 'Statut', 'UPC', 'Piste', 'N°', 'ISRC', 'Durée', 'Explicite']];
  for (const r of items) r.tracks.forEach((t, i) => rows.push([r.title, r.artist, TYPES[r.type], r.date, STATUSES[r.status], r.upc, t.title, i + 1, formatISRC(t.isrc), formatDuration(t.duration), t.explicit ? 'oui' : 'non']));
  return rows.map(r => r.map(csvCell).join(';')).join('\n');
}
export function exportCatalog(items, now = new Date()) { return JSON.stringify({ schema: 'warlike.music-catalog.v1', exportedAt: now.toISOString(), releases: items }, null, 2); }
export function importCatalog(storage, text) {
  let data; try { data = JSON.parse(text); } catch { throw Error('Fichier JSON illisible'); }
  const list = Array.isArray(data) ? data : data?.releases;
  if (!Array.isArray(list)) throw Error('Aucune sortie trouvée dans ce fichier');
  const incoming = list.map(x => createRelease(migrate(x.schema ? x : { ...x, schema: 'warlike.release.v1' })));
  const current = readReleases(storage), ids = new Set(current.map(x => x.id));
  const merged = [...current.map(x => incoming.find(y => y.id === x.id) || x), ...incoming.filter(x => !ids.has(x.id))];
  writeReleases(storage, merged);
  return { added: incoming.filter(x => !ids.has(x.id)).length, updated: incoming.filter(x => ids.has(x.id)).length };
}
