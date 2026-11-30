// WarLike Music Industry Center — aides à la préparation : tri, rétroplanning, ISRC, doublons, partages, fiche.
// Fonctions pures : rien n'est lu ni écrit ici, et rien n'est envoyé à une plateforme.
import { TYPES, STATUSES, normalizeISRC, isValidISRC, formatISRC, formatDuration, readiness, splitsTotal, totalDuration } from './releases.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const fr = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' });

export const SORTS = { date: 'Date de sortie', title: 'Titre', artist: 'Artiste', updated: 'Dernière modification', progress: 'Contrôles restants' };
// Trie une copie de la liste. « date » garde l'ordre historique du catalogue (sans date d'abord, puis du plus récent au plus ancien).
export function sortReleases(items, key = 'date') {
  const list = [...items];
  if (key === 'title') return list.sort((a, b) => fr(a.title, b.title) || fr(a.artist, b.artist));
  if (key === 'artist') return list.sort((a, b) => fr(a.artist, b.artist) || (a.date || '9999').localeCompare(b.date || '9999'));
  if (key === 'updated') return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (key === 'progress') return list.sort((a, b) => (readiness(b).total - readiness(b).done) - (readiness(a).total - readiness(a).done) || fr(a.title, b.title));
  return list.sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999') || b.updatedAt.localeCompare(a.updatedAt));
}

// Rétroplanning indicatif autour de la date de sortie. Les délais réels dépendent du distributeur choisi.
export const MILESTONES = [
  { id: 'masters', offset: -28, label: 'Masters et pochette finalisés' },
  { id: 'delivery', offset: -21, label: 'Envoi au distributeur' },
  { id: 'announce', offset: -14, label: 'Annonce de la sortie' },
  { id: 'reminder', offset: -7, label: 'Rappel et contenus de promotion' },
  { id: 'release', offset: 0, label: 'Jour de sortie' },
  { id: 'review', offset: 7, label: 'Bilan de la première semaine' },
];
const shift = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
export function timeline(release, today = new Date().toISOString().slice(0, 10)) {
  if (!DATE.test(release?.date || '') || !DATE.test(today)) return [];
  return MILESTONES.map(m => {
    const date = shift(release.date, m.offset), days = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
    return { id: m.id, label: m.label, offset: m.offset, date, days, state: days < 0 ? 'passé' : days === 0 ? 'aujourd’hui' : 'à venir' };
  });
}

// ISRC suivant : même pays, même déclarant, même année, numéro + 1.
export function nextISRC(isrc) {
  const n = normalizeISRC(isrc); if (!isValidISRC(n)) return null;
  const number = Number(n.slice(7)); if (number >= 99999) return null;
  return n.slice(0, 7) + String(number + 1).padStart(5, '0');
}
// Remplit les ISRC vides à la suite du dernier ISRC valide de la liste, sans réutiliser un code déjà présent ni un code de `taken`.
export function fillISRC(tracks, taken = []) {
  const used = new Set([...tracks.map(t => normalizeISRC(t.isrc)), ...taken.map(normalizeISRC)].filter(isValidISRC));
  let last = null, filled = 0;
  const out = tracks.map(t => {
    const current = normalizeISRC(t.isrc);
    if (isValidISRC(current)) { last = current; return t; }
    if (current || !last) return t; // un code saisi mais invalide n'est jamais écrasé
    let candidate = nextISRC(last); while (candidate && used.has(candidate)) candidate = nextISRC(candidate);
    if (!candidate) return t;
    used.add(candidate); last = candidate; filled++; return { ...t, isrc: candidate };
  });
  return { tracks: out, filled };
}

// Codes en double : un ISRC désigne un seul enregistrement, un UPC une seule sortie.
export function conflicts(items, release) {
  const out = [], others = items.filter(x => x.id !== release.id), seen = new Map();
  (release.tracks || []).forEach((t, i) => {
    const code = normalizeISRC(t.isrc); if (!isValidISRC(code)) return;
    if (seen.has(code)) out.push({ kind: 'isrc', code, message: `ISRC ${formatISRC(code)} utilisé par les pistes ${seen.get(code) + 1} et ${i + 1}` }); else seen.set(code, i);
    const other = others.find(x => x.tracks.some(y => normalizeISRC(y.isrc) === code));
    if (other) out.push({ kind: 'isrc', code, message: `ISRC ${formatISRC(code)} déjà utilisé dans « ${other.title} »` });
  });
  const upc = String(release.upc || '').replace(/\s/g, '');
  if (upc) { const other = others.find(x => x.upc === upc); if (other) out.push({ kind: 'upc', code: upc, message: `UPC ${upc} déjà utilisé par « ${other.title} »` }); }
  return out;
}

// Parts égales qui totalisent exactement 100 % (le reste d'arrondi va aux premiers noms).
export function equalSplits(names) {
  const list = names.map(n => String(n ?? '').trim()).filter(Boolean); if (!list.length) return [];
  const base = Math.floor(10000 / list.length), rest = 10000 - base * list.length;
  return list.map((name, i) => ({ name, share: (base + (i < rest ? 1 : 0)) / 100 }));
}
// Répartit un montant en centimes selon les parts. Quand le total fait 100 %, les centimes restants sont attribués aux plus grands restes.
export function splitAmounts(splits, cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) throw Error('Montant invalide');
  const rows = splits.filter(s => s.name).map(s => { const exact = cents * (Number(s.share) || 0) / 100; return { name: s.name, share: Number(s.share) || 0, cents: Math.floor(exact + 1e-9), rest: exact - Math.floor(exact + 1e-9) }; });
  const total = splitsTotal(splits.filter(s => s.name));
  if (total === 100) { let left = cents - rows.reduce((n, r) => n + r.cents, 0); for (const r of [...rows].sort((a, b) => b.rest - a.rest)) { if (left < 1) break; r.cents++; left--; } }
  const allocated = rows.reduce((n, r) => n + r.cents, 0);
  return { rows: rows.map(({ name, share, cents }) => ({ name, share, cents })), allocated, unallocated: cents - allocated, complete: total === 100 };
}

// Fiche texte d'une sortie, à coller dans un e-mail ou le formulaire d'un distributeur.
export function releaseSheet(r) {
  const rd = readiness(r), lines = [
    `${r.title} — ${r.artist}`, `${TYPES[r.type]} · ${STATUSES[r.status]} · ${r.date ? 'sortie le ' + r.date.split('-').reverse().join('/') : 'date à définir'}`,
    ...(r.label ? ['Label : ' + r.label] : []), ...(r.genre ? ['Genre : ' + r.genre] : []), ...(r.upc ? ['UPC / EAN : ' + r.upc] : []), '',
    `Pistes (${r.tracks.length} · ${formatDuration(totalDuration(r))})`,
    ...r.tracks.map((t, i) => `${i + 1}. ${t.title || 'Sans titre'} — ${formatDuration(t.duration)}${t.isrc ? ' — ISRC ' + formatISRC(t.isrc) : ''}${t.explicit ? ' — explicite' : ''}`),
  ];
  if (r.credits.length) lines.push('', 'Crédits', ...r.credits.map(c => `${c.role} : ${c.name}`));
  if (r.splits.length) lines.push('', `Partages de droits (${splitsTotal(r.splits)} %)`, ...r.splits.map(s => `${s.name} : ${s.share} %`));
  if (r.notes) lines.push('', 'Notes', r.notes);
  const missing = rd.checks.filter(c => !c.ok).map(c => c.label);
  lines.push('', missing.length ? `Contrôles restants (${missing.length}) : ${missing.join(' ; ')}` : 'Liste de contrôle complète.');
  return lines.join('\n');
}
