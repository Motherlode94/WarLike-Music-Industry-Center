import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelease, readiness } from '../public/releases.mjs';
import { SORTS, sortReleases, timeline, nextISRC, fillISRC, conflicts, equalSplits, splitAmounts, releaseSheet } from '../public/planning.mjs';

const rel = (over = {}) => createRelease({ title: 'Lumière', artist: 'SEVEN', type: 'single', date: '2027-03-01', cover: 'data:image/png;base64,AAAA', upc: '036000291452',
  tracks: [{ title: 'Lumière', isrc: 'FR-Z03-14-00212', duration: '3:24' }], credits: [{ name: 'AERYN', role: 'Artiste principal' }], splits: [{ name: 'AERYN', share: 60 }, { name: 'NOA', share: 40 }], ...over });

test('sorting never mutates the catalogue and covers every key', () => {
  const a = { ...rel({ id: 'a', title: 'Zénith', artist: 'Bob', date: '2027-01-01' }), updatedAt: '2026-01-03' }, b = { ...rel({ id: 'b', title: 'aube', artist: 'alice', date: '2027-05-01', upc: '' }), updatedAt: '2026-01-02' }, c = { ...rel({ id: 'c', title: 'Écho', artist: 'Bob', date: '', cover: '', upc: '' }), updatedAt: '2026-01-05' };
  const items = [a, b, c], ids = k => sortReleases(items, k).map(x => x.id);
  assert.deepEqual(ids('date'), ['c', 'b', 'a']); assert.deepEqual(ids(), ['c', 'b', 'a']); assert.deepEqual(ids('title'), ['b', 'c', 'a']);
  assert.deepEqual(ids('artist'), ['b', 'a', 'c']); assert.deepEqual(ids('updated'), ['c', 'a', 'b']); assert.deepEqual(ids('progress'), ['c', 'b', 'a']);
  assert.deepEqual(items.map(x => x.id), ['a', 'b', 'c']); assert.deepEqual(Object.keys(SORTS), ['date', 'title', 'artist', 'updated', 'progress']);
});

test('timeline places six milestones around the release date', () => {
  const t = timeline(rel(), '2027-02-15');
  assert.deepEqual(t.map(s => [s.id, s.date, s.days, s.state]), [['masters', '2027-02-01', -14, 'passé'], ['delivery', '2027-02-08', -7, 'passé'], ['announce', '2027-02-15', 0, 'aujourd’hui'], ['reminder', '2027-02-22', 7, 'à venir'], ['release', '2027-03-01', 14, 'à venir'], ['review', '2027-03-08', 21, 'à venir']]);
  assert.deepEqual(timeline(rel({ date: '' }), '2027-02-15'), []); assert.deepEqual(timeline(null), []);
  assert.equal(timeline(rel({ date: '2028-03-01' }), '2028-02-29')[0].date, '2028-02-02');
});

test('next ISRC increments the designation code only', () => {
  assert.equal(nextISRC('FR-Z03-14-00212'), 'FRZ031400213'); assert.equal(nextISRC('frz031400999'), 'FRZ031401000');
  assert.equal(nextISRC('FRZ031499999'), null); assert.equal(nextISRC('nope'), null); assert.equal(nextISRC(''), null);
});

test('fillISRC continues the sequence, skips used codes, never overwrites', () => {
  const tracks = [{ title: 'A', isrc: '' }, { title: 'B', isrc: 'FR-Z03-27-00010' }, { title: 'C', isrc: '' }, { title: 'D', isrc: 'FRZ032700011' }, { title: 'E', isrc: '' }, { title: 'F', isrc: 'XX' }, { title: 'G', isrc: '' }];
  const r = fillISRC(tracks, ['FR-Z03-27-00013']);
  assert.deepEqual(r.tracks.map(t => t.isrc), ['', 'FR-Z03-27-00010', 'FRZ032700012', 'FRZ032700011', 'FRZ032700014', 'XX', 'FRZ032700015']);
  assert.equal(r.filled, 3); assert.equal(tracks[2].isrc, ''); assert.deepEqual(fillISRC([{ isrc: '' }, { isrc: '' }]), { tracks: [{ isrc: '' }, { isrc: '' }], filled: 0 });
});

test('conflicts report duplicated ISRC and UPC, ignoring the release itself', () => {
  const a = rel({ id: 'a' }), b = rel({ id: 'b', title: 'Ombre', upc: '036000291452', tracks: [{ title: 'Un', isrc: 'FRZ031400212', duration: 100 }, { title: 'Deux', isrc: 'FR-Z03-14-00300', duration: 100 }, { title: 'Trois', isrc: 'FRZ031400300', duration: 100 }] });
  assert.deepEqual(conflicts([a], a), []); assert.deepEqual(conflicts([a, b], a).map(c => c.kind), ['isrc', 'upc']);
  const c = conflicts([a, b], b); assert.deepEqual(c.map(x => x.kind), ['isrc', 'isrc', 'upc']);
  assert.match(c[0].message, /FR-Z03-14-00212 déjà utilisé dans « Lumière »/); assert.match(c[1].message, /pistes 2 et 3/); assert.match(c[2].message, /UPC 036000291452 déjà utilisé par « Lumière »/);
  assert.deepEqual(conflicts([a], rel({ id: 'n', upc: '', tracks: [{ title: 'x', isrc: 'bad' }] })), []);
});

test('equal splits always total exactly 100', () => {
  assert.deepEqual(equalSplits(['A', 'B']), [{ name: 'A', share: 50 }, { name: 'B', share: 50 }]);
  assert.deepEqual(equalSplits([' A ', '', 'B', 'C']), [{ name: 'A', share: 33.34 }, { name: 'B', share: 33.33 }, { name: 'C', share: 33.33 }]);
  for (let n = 1; n <= 12; n++) assert.equal(Math.round(equalSplits(Array.from({ length: n }, (_, i) => 'N' + i)).reduce((s, x) => s + x.share * 100, 0)), 10000);
  assert.deepEqual(equalSplits([]), []);
  assert.equal(readiness(rel({ splits: equalSplits(['A', 'B', 'C', 'D', 'E', 'F', 'G']) })).checks.find(c => c.id === 'splits').ok, true);
});

test('split amounts distribute every cent when shares total 100', () => {
  const r = splitAmounts([{ name: 'A', share: 33.34 }, { name: 'B', share: 33.33 }, { name: 'C', share: 33.33 }], 10000);
  assert.deepEqual(r.rows.map(x => x.cents), [3334, 3333, 3333]); assert.equal(r.allocated, 10000); assert.equal(r.unallocated, 0); assert.equal(r.complete, true);
  const odd = splitAmounts([{ name: 'A', share: 50 }, { name: 'B', share: 50 }], 101); assert.equal(odd.allocated, 101); assert.deepEqual(odd.rows.map(x => x.cents).sort(), [50, 51]);
  const part = splitAmounts([{ name: 'A', share: 60 }, { name: '', share: 40 }], 1000); assert.deepEqual(part.rows, [{ name: 'A', share: 60, cents: 600 }]); assert.equal(part.unallocated, 400); assert.equal(part.complete, false);
  assert.equal(splitAmounts([{ name: 'A', share: 70 }, { name: 'B', share: 70 }], 1000).unallocated, -400);
  assert.throws(() => splitAmounts([], -1)); assert.throws(() => splitAmounts([], 1.5)); assert.deepEqual(splitAmounts([], 0), { rows: [], allocated: 0, unallocated: 0, complete: false });
});

test('release sheet lists metadata, tracks, credits, splits and remaining checks', () => {
  const full = releaseSheet(rel({ label: 'WarLike Records', genre: 'Pop', notes: 'Version radio' }));
  for (const s of ['Lumière — SEVEN', 'Single · Brouillon · sortie le 01/03/2027', 'Label : WarLike Records', 'UPC / EAN : 036000291452', '1. Lumière — 3:24 — ISRC FR-Z03-14-00212', 'Artiste principal : AERYN', 'Partages de droits (100 %)', 'NOA : 40 %', 'Version radio', 'Liste de contrôle complète.']) assert.ok(full.includes(s), s);
  const bare = releaseSheet(createRelease({ title: 'Vide', artist: 'X' }));
  assert.ok(bare.includes('date à définir')); assert.match(bare, /Contrôles restants \(8\)/); assert.equal(bare.includes('Crédits'), false); assert.equal(bare.includes('Label'), false);
});
