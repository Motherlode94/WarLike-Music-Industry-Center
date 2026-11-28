import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidISRC, formatISRC, isValidUPC, parseDuration, formatDuration, splitsTotal, createRelease, migrate, readReleases, addRelease, updateRelease, removeRelease, duplicateRelease, readiness, canSetStatus, daysUntil, upcoming, stats, search, toCSV, exportCatalog, importCatalog, KEY } from '../public/releases.mjs';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const complete = (over = {}) => createRelease({
  title: 'Lumière', artist: 'SEVEN', type: 'single', date: '2027-03-01', cover: 'data:image/png;base64,AAAA', upc: '036000291452',
  tracks: [{ title: 'Lumière', isrc: 'FR-Z03-14-00212', duration: '3:24' }], credits: [{ name: 'AERYN', role: 'Artiste principal' }],
  splits: [{ name: 'AERYN', share: 60 }, { name: 'NOA', share: 40 }], ...over });

test('ISRC and UPC/EAN validation', () => {
  assert.ok(isValidISRC('FR-Z03-14-00212')); assert.ok(isValidISRC('frz031400212')); assert.equal(formatISRC('FRZ031400212'), 'FR-Z03-14-00212');
  assert.ok(!isValidISRC('FR-Z03-14-0021')); assert.ok(!isValidISRC('1RZ031400212'));
  assert.ok(isValidUPC('036000291452')); assert.ok(isValidUPC('4006381333931')); assert.ok(!isValidUPC('036000291453')); assert.ok(!isValidUPC('12345'));
});

test('durations and splits', () => {
  assert.equal(parseDuration('3:24'), 204); assert.equal(parseDuration('1:02:03'), 3723); assert.equal(parseDuration('95'), 95); assert.equal(parseDuration('abc'), 0);
  assert.equal(formatDuration(204), '3:24'); assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(splitsTotal([{ share: 33.33 }, { share: 33.33 }, { share: 33.34 }]), 100);
});

test('v1 drafts are migrated, not lost', () => {
  const s = mem(); s.setItem(KEY, JSON.stringify([{ schema: 'warlike.release.v1', id: 'old', title: 'Song', artist: 'Artist', date: '', status: 'draft', assets: [] }]));
  const [r] = readReleases(s); assert.equal(r.schema, 'warlike.release.v2'); assert.equal(r.id, 'old'); assert.deepEqual(r.tracks, []);
  assert.throws(() => migrate({ schema: 'autre' }));
});

test('add, update, duplicate and remove', () => {
  const s = mem(); const a = addRelease(s, { title: 'A', artist: 'X', id: '1' });
  assert.throws(() => addRelease(s, { title: 'B', artist: 'X', id: '1' }), /dupliqué/);
  const u = updateRelease(s, '1', { genre: 'Pop', tracks: [{ title: 'Intro', duration: '1:00', isrc: 'fr-z03-14-00212' }] });
  assert.equal(u.genre, 'Pop'); assert.equal(u.tracks[0].isrc, 'FRZ031400212'); assert.equal(u.createdAt, a.createdAt);
  const d = duplicateRelease(s, '1'); assert.notEqual(d.id, '1'); assert.equal(d.tracks[0].isrc, ''); assert.equal(d.status, 'draft');
  removeRelease(s, '1'); assert.deepEqual(readReleases(s).map(x => x.id), [d.id]);
});

test('readiness checklist gates the status workflow', () => {
  const r = complete(); assert.ok(readiness(r).ok);
  assert.ok(canSetStatus(r, 'ready').ok); assert.ok(canSetStatus(r, 'scheduled', '2027-01-01').ok); assert.ok(!canSetStatus(r, 'released', '2027-01-01').ok);
  assert.ok(canSetStatus(r, 'released', '2027-03-01').ok);
  const bad = complete({ splits: [{ name: 'A', share: 50 }] }); assert.ok(!readiness(bad).ok); assert.match(canSetStatus(bad, 'ready').reason, /incomplète/);
  assert.ok(!readiness(complete({ type: 'album' })).checks.find(c => c.id === 'tracks').ok);
  assert.ok(canSetStatus(bad, 'draft').ok);
});

test('dashboard, search and calendar helpers', () => {
  const items = [complete({ id: 'a', status: 'scheduled' }), complete({ id: 'b', title: 'Néon', date: '2026-01-01', status: 'released' }), createRelease({ id: 'c', title: 'Brouillon', artist: 'Z' })];
  assert.equal(daysUntil('2027-03-01', '2027-02-27'), 2);
  assert.equal(upcoming(items, '2027-01-01')[0].id, 'a');
  const st = stats(items, '2027-01-01'); assert.equal(st.total, 3); assert.equal(st.released, 1); assert.equal(st.next.id, 'a');
  assert.deepEqual(search(items, { q: 'neon' }).map(x => x.id), []); assert.deepEqual(search(items, { q: 'néon' }).map(x => x.id), ['b']);
  assert.deepEqual(search(items, { status: 'draft' }).map(x => x.id), ['c']);
});

test('CSV and JSON export / import round-trip', () => {
  const csv = toCSV([complete({ title: 'A; B' })]); assert.match(csv, /"A; B"/); assert.match(csv, /FR-Z03-14-00212/);
  const s = mem(); const r = complete({ id: 'x' });
  const res = importCatalog(s, exportCatalog([r])); assert.deepEqual(res, { added: 1, updated: 0 });
  assert.deepEqual(importCatalog(s, exportCatalog([{ ...r, genre: 'Synthwave' }])), { added: 0, updated: 1 });
  assert.equal(readReleases(s)[0].genre, 'Synthwave');
  assert.throws(() => importCatalog(s, 'pas du json'), /illisible/);
  assert.throws(() => createRelease({ title: 'A', artist: 'B', cover: 'data:image/png;base64,' + 'A'.repeat(460000) }), /lourde/);
});
