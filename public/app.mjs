import { TYPES, STATUSES, ROLES, readReleases, addRelease, updateRelease, removeRelease, duplicateRelease, readiness, canSetStatus, isValidISRC, formatISRC, isValidUPC, parseDuration, formatDuration, splitsTotal, totalDuration, daysUntil, upcoming, stats, search, toCSV, exportCatalog, importCatalog } from './releases.mjs';
import { SORTS, sortReleases, timeline, fillISRC, conflicts, equalSplits, splitAmounts, releaseSheet } from './planning.mjs';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); for (const k of kids) n.append(k); return n; };
const today = () => new Date().toISOString().slice(0, 10);
let items = [], editing = null, draft = null, month = new Date(); month.setDate(1);

function toast(msg) { const t = $('#status'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3200); }
function load() { try { items = readReleases(localStorage); } catch (e) { items = []; toast(e.message); } }
function download(name, text, type) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const when = r => r.date ? new Date(r.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date à définir';
const countdown = d => d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : 'J-' + d;

// Vue d'ensemble
function renderStats() {
  const s = stats(items, today()), box = $('#stats');
  const card = (n, label) => el('div', { className: 'stat' }, el('b', { textContent: n }), el('span', { textContent: label }));
  const next = el('div', { className: 'stat next' });
  if (s.next) next.append(el('span', { textContent: 'Prochaine sortie' }), el('b', { textContent: s.next.title + ' — ' + s.next.artist }), el('i', { textContent: when(s.next) + ' · ' + countdown(daysUntil(s.next.date, today())) }));
  else next.append(el('span', { textContent: 'Prochaine sortie' }), el('b', { textContent: 'Aucune date prévue' }));
  box.replaceChildren(card(s.total, 'sorties'), card(s.draft, 'brouillons'), card(s.ready + s.scheduled, 'prêtes ou planifiées'), card(s.released, 'sorties publiées'), next);
}

// Catalogue
function renderList() {
  const list = sortReleases(search(items, { q: $('#q').value, status: $('#fStatus').value, type: $('#fType').value }), $('#fSort').value), box = $('#list');
  if (!items.length) return box.replaceChildren(el('div', { className: 'empty' }, 'Aucune sortie pour l’instant. ', el('button', { className: 'primary', textContent: 'Créer la première', onclick: () => openEditor() })));
  if (!list.length) return box.replaceChildren(el('div', { className: 'empty', textContent: 'Aucune sortie ne correspond à cette recherche.' }));
  box.replaceChildren(...list.map(r => {
    const rd = readiness(r), d = daysUntil(r.date, today());
    const pic = r.cover ? el('img', { src: r.cover, alt: '' }) : el('span', { className: 'noimg' });
    const info = el('div', {}, el('b', { textContent: r.title }), el('small', { textContent: r.artist + (r.label ? ' · ' + r.label : '') }),
      el('div', { className: 'meta' }, el('span', { className: 'pill ' + r.status, textContent: STATUSES[r.status] }), el('span', { textContent: TYPES[r.type] + ' · ' + r.tracks.length + ' piste' + (r.tracks.length > 1 ? 's' : '') + ' · ' + formatDuration(totalDuration(r)) }),
        el('span', { textContent: when(r) + (d !== null && d >= 0 && r.status !== 'released' ? ' · ' + countdown(d) : '') })));
    const prog = el('div', { className: 'prog' }, el('div', { className: 'bar' }, el('i', { style: `width:${rd.done / rd.total * 100}%` })), el('small', { textContent: rd.done + '/' + rd.total + ' contrôles' }));
    return el('button', { className: 'card', type: 'button', onclick: () => openEditor(r.id), ariaLabel: 'Ouvrir ' + r.title }, pic, info, prog);
  }));
}

// Calendrier mensuel
function renderCalendar() {
  $('#calTitle').textContent = month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const first = new Date(month), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const cells = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => el('span', { className: 'dow', textContent: d }));
  for (let i = 0; i < 42; i++) {
    const day = new Date(start); day.setDate(start.getDate() + i); const iso = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
    const c = el('div', { className: 'day' + (day.getMonth() !== month.getMonth() ? ' out' : '') + (iso === today() ? ' today' : ''), textContent: day.getDate() });
    for (const r of items.filter(x => x.date === iso)) c.append(el('span', { className: 'dot ' + r.status, title: r.title + ' — ' + STATUSES[r.status], onclick: () => openEditor(r.id) }));
    cells.push(c);
  }
  $('#grid').replaceChildren(...cells);
  const up = upcoming(items, today()).slice(0, 5);
  $('#upcoming').replaceChildren(...(up.length ? up.map(r => el('li', {}, el('span', { textContent: r.title }), el('i', { textContent: countdown(daysUntil(r.date, today())) }))) : [el('li', { textContent: 'Rien de prévu.' })]));
}
function render() { renderStats(); renderList(); renderCalendar(); }

// Éditeur
const form = $('#form'), F = n => form.elements[n];
function openEditor(id) {
  editing = id || null; const src = id ? items.find(x => x.id === id) : null;
  draft = structuredClone(src || { title: '', artist: '', type: 'single', date: '', genre: '', label: '', upc: '', cover: '', notes: '', status: 'draft', tracks: [{ title: '', isrc: '', duration: 0, explicit: false }], credits: [], splits: [] });
  $('#edTitle').textContent = src ? src.title : 'Nouvelle sortie';
  for (const k of ['title', 'artist', 'type', 'date', 'genre', 'label', 'upc', 'notes']) F(k).value = draft[k] || '';
  $('#del').hidden = $('#dup').hidden = !src; $('#splitAmount').value = ''; renderCover(); renderTracks(); renderCredits(); renderSplits(); renderChecks(); $('#editor').showModal();
}
function readForm() { for (const k of ['title', 'artist', 'type', 'date', 'genre', 'label', 'upc', 'notes']) draft[k] = F(k).value; }
function renderCover() { $('#coverImg').hidden = !draft.cover; $('#coverEmpty').hidden = !!draft.cover; if (draft.cover) $('#coverImg').src = draft.cover; }
function renderTracks() {
  $('#tracks').replaceChildren(...draft.tracks.map((t, i) => {
    const title = el('input', { value: t.title, placeholder: 'Titre de la piste', ariaLabel: 'Titre piste ' + (i + 1), oninput: e => { t.title = e.target.value; renderChecks(); } });
    const isrc = el('input', { value: formatISRC(t.isrc), placeholder: 'FR-XXX-26-00001', ariaLabel: 'ISRC piste ' + (i + 1), oninput: e => { t.isrc = e.target.value; e.target.className = !t.isrc ? '' : isValidISRC(t.isrc) ? 'ok' : 'bad'; renderChecks(); }, onblur: e => { e.target.value = formatISRC(t.isrc); } });
    isrc.className = !t.isrc ? '' : isValidISRC(t.isrc) ? 'ok' : 'bad';
    const dur = el('input', { value: t.duration ? formatDuration(t.duration) : '', placeholder: '3:30', ariaLabel: 'Durée piste ' + (i + 1), oninput: e => { t.duration = parseDuration(e.target.value); renderTotal(); renderChecks(); } });
    const ex = el('input', { type: 'checkbox', checked: t.explicit, ariaLabel: 'Explicite', onchange: e => t.explicit = e.target.checked });
    const move = (d) => { const j = i + d; if (j < 0 || j >= draft.tracks.length) return; [draft.tracks[i], draft.tracks[j]] = [draft.tracks[j], draft.tracks[i]]; renderTracks(); };
    return el('tr', {}, el('td', { textContent: i + 1 }), el('td', {}, title), el('td', {}, isrc), el('td', {}, dur), el('td', {}, ex),
      el('td', {}, el('button', { type: 'button', textContent: '↑', ariaLabel: 'Monter', onclick: () => move(-1) }), el('button', { type: 'button', textContent: '↓', ariaLabel: 'Descendre', onclick: () => move(1) }), el('button', { type: 'button', textContent: '×', ariaLabel: 'Retirer la piste', onclick: () => { draft.tracks.splice(i, 1); renderTracks(); renderChecks(); } })));
  }));
  renderTotal();
}
function renderTotal() { $('#trackTotal').textContent = draft.tracks.length + ' · ' + formatDuration(draft.tracks.reduce((s, t) => s + (t.duration || 0), 0)); }
function renderCredits() {
  $('#credits').replaceChildren(...draft.credits.map((c, i) => el('div', { className: 'row' },
    el('input', { value: c.name, placeholder: 'Nom', ariaLabel: 'Nom du crédit', oninput: e => { c.name = e.target.value; renderChecks(); } }),
    Object.assign(el('select', { ariaLabel: 'Rôle', onchange: e => c.role = e.target.value }, ...ROLES.map(r => el('option', { value: r, textContent: r }))), { value: c.role || ROLES[0] }),
    el('button', { type: 'button', textContent: '×', ariaLabel: 'Retirer', onclick: () => { draft.credits.splice(i, 1); renderCredits(); renderChecks(); } }))));
}
function renderSplits() {
  $('#splits').replaceChildren(...draft.splits.map((s, i) => el('div', { className: 'row split' },
    el('input', { value: s.name, placeholder: 'Ayant droit', ariaLabel: 'Ayant droit', oninput: e => { s.name = e.target.value; renderChecks(); } }),
    el('input', { type: 'number', min: 0, max: 100, step: .01, value: s.share ?? '', placeholder: '%', ariaLabel: 'Part en pourcentage', oninput: e => { s.share = Number(e.target.value); renderSplitMeter(); renderChecks(); } }),
    el('button', { type: 'button', textContent: '×', ariaLabel: 'Retirer', onclick: () => { draft.splits.splice(i, 1); renderSplits(); renderChecks(); } }))));
  renderSplitMeter();
}
const euros = c => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
function renderSplitMeter() { const t = splitsTotal(draft.splits.filter(s => s.name)); $('#splitTotal').textContent = t + ' %'; $('#splitBar').style.width = Math.min(100, t) + '%'; $('#splitBar').parentElement.className = 'meter' + (t === 100 ? ' ok' : t > 100 ? ' over' : ''); renderAmounts(); }
// Simulation : répartition d'un montant selon les parts saisies. Rien n'est versé ni enregistré.
function renderAmounts() {
  const raw = $('#splitAmount').value.trim().replace(',', '.'), box = $('#splitAmounts'), value = Number(raw);
  if (!raw) return box.replaceChildren();
  if (!Number.isFinite(value) || value < 0 || value > 1e9) return box.replaceChildren(el('li', { textContent: 'Montant invalide.' }));
  const r = splitAmounts(draft.splits, Math.round(value * 100));
  if (!r.rows.length) return box.replaceChildren(el('li', { textContent: 'Ajoutez un ayant droit.' }));
  box.replaceChildren(...r.rows.map(x => el('li', {}, el('span', { textContent: x.name + ' · ' + x.share + ' %' }), el('b', { textContent: euros(x.cents) }))),
    ...(r.complete ? [] : [el('li', { className: 'warn', textContent: 'Le total des parts ne fait pas 100 % : ' + euros(Math.abs(r.unallocated)) + (r.unallocated >= 0 ? ' non réparti.' : ' en trop.') })]));
}
function renderTimeline() {
  const steps = timeline(draft, today()), box = $('#timeline');
  if (!steps.length) return box.replaceChildren(el('li', { className: 'muted', textContent: 'Choisissez une date de sortie pour afficher le rétroplanning.' }));
  box.replaceChildren(...steps.map(s => el('li', { className: s.state === 'passé' ? 'past' : s.state === 'aujourd’hui' ? 'now' : '' },
    el('span', { textContent: s.label }), el('i', { textContent: s.date.split('-').reverse().join('/') + ' · ' + (s.days === 0 ? 'aujourd’hui' : s.days > 0 ? 'dans ' + s.days + ' j' : 'il y a ' + -s.days + ' j') }))));
}
function renderChecks() {
  readForm(); const r = { ...draft, tracks: draft.tracks.map(t => ({ ...t, isrc: String(t.isrc || '').toUpperCase().replace(/[-\s]/g, '') })), credits: draft.credits.filter(c => c.name), splits: draft.splits.filter(s => s.name) };
  const dup = conflicts(items, { ...r, id: editing || '' }); $('#conflicts').replaceChildren(...dup.map(c => el('li', { textContent: c.message }))); $('#conflicts').hidden = !dup.length; renderTimeline();
  const rd = readiness(r); $('#checks').replaceChildren(...rd.checks.map(c => el('li', { className: c.ok ? 'ok' : '', textContent: c.label })));
  const upc = draft.upc.trim(); $('#upcHint').textContent = !upc ? '' : isValidUPC(upc) ? 'Code valide' : 'Code invalide (chiffre de contrôle)'; $('#upcHint').className = 'hint ' + (!upc ? '' : isValidUPC(upc) ? 'ok' : 'bad');
  const reasons = [];
  $('#statusBtns').replaceChildren(...Object.entries(STATUSES).map(([k, label]) => { const can = canSetStatus(r, k, today()); if (!can.ok && k !== 'draft') reasons.push(label + ' : ' + can.reason);
    return el('button', { type: 'button', textContent: label, disabled: !can.ok, ariaPressed: String(draft.status === k), onclick: () => { draft.status = k; renderChecks(); } }); }));
  if (!canSetStatus(r, draft.status, today()).ok) draft.status = 'draft';
  $('#statusHint').textContent = [...new Set(reasons.map(x => x.split(' : ')[1]))].map(x => x === 'Liste de contrôle incomplète' ? x : x).join(' · ') || 'Tous les statuts sont disponibles. « Sorti » reste une indication : rien n’est publié automatiquement.';
}
form.addEventListener('input', e => { if (['title', 'artist', 'type', 'date', 'upc'].includes(e.target.name)) renderChecks(); });

// Pochette : réduite à 600 px en JPEG pour rester légère dans le stockage du navigateur
$('#coverFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const bmp = await createImageBitmap(f), side = Math.min(bmp.width, bmp.height), c = el('canvas', { width: 600, height: 600 });
    c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 600, 600);
    draft.cover = c.toDataURL('image/jpeg', .82); renderCover(); renderChecks(); } catch { toast('Image illisible'); }
});
$('#coverDel').onclick = () => { draft.cover = ''; renderCover(); renderChecks(); };
$('#addTrack').onclick = () => { draft.tracks.push({ title: '', isrc: '', duration: 0, explicit: false }); renderTracks(); renderChecks(); };
$('#fillIsrc').onclick = () => { const taken = items.filter(x => x.id !== editing).flatMap(x => x.tracks.map(t => t.isrc)), r = fillISRC(draft.tracks, taken); draft.tracks = r.tracks; renderTracks(); renderChecks(); toast(r.filled ? r.filled + ' ISRC complété(s) à la suite : vérifiez-les avant l’envoi' : 'Rien à compléter : saisissez d’abord un ISRC valide sur une piste précédente'); };
$('#equalSplits').onclick = () => { const names = draft.splits.map(s => s.name).filter(n => n && n.trim()); const source = names.length ? names : [...new Set(draft.credits.map(c => c.name.trim()).filter(Boolean))]; if (!source.length) return toast('Ajoutez d’abord des ayants droit ou des crédits'); draft.splits = equalSplits(source); renderSplits(); renderChecks(); };
$('#splitAmount').addEventListener('input', e => { e.stopPropagation(); renderAmounts(); });
$('#sheet').onclick = async () => { readForm(); let text; try { text = releaseSheet({ ...draft, tracks: draft.tracks.filter(t => t.title || t.isrc || t.duration).map(t => ({ ...t, duration: t.duration || 0 })), credits: draft.credits.filter(c => c.name), splits: draft.splits.filter(s => s.name) }); } catch (e) { return toast(e.message); }
  try { await navigator.clipboard.writeText(text); toast('Fiche copiée dans le presse-papiers'); } catch { download('fiche-' + (draft.title || 'sortie').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.txt', text, 'text/plain'); toast('Copie refusée par le navigateur : fiche téléchargée'); } };
$('#addCredit').onclick = () => { draft.credits.push({ name: '', role: ROLES[0] }); renderCredits(); };
$('#addSplit').onclick = () => { draft.splits.push({ name: '', share: Math.max(0, 100 - splitsTotal(draft.splits)) }); renderSplits(); renderChecks(); };
const close = () => $('#editor').close();
$('#closeEd').onclick = close; $('#cancel').onclick = close;
form.addEventListener('submit', e => {
  e.preventDefault(); readForm();
  const data = { ...draft, tracks: draft.tracks.filter(t => t.title || t.isrc || t.duration), credits: draft.credits.filter(c => c.name), splits: draft.splits.filter(s => s.name) };
  try { const saved = editing ? updateRelease(localStorage, editing, data) : addRelease(localStorage, data); load(); render(); close(); toast('« ' + saved.title + ' » enregistré'); }
  catch (err) { toast(err.name === 'QuotaExceededError' ? 'Stockage du navigateur plein : exportez puis retirez des pochettes' : err.message); }
});
$('#del').onclick = () => { if (!editing || !confirm('Supprimer cette sortie ?')) return; removeRelease(localStorage, editing); load(); render(); close(); toast('Sortie supprimée'); };
$('#dup').onclick = () => { if (!editing) return; const d = duplicateRelease(localStorage, editing); load(); render(); close(); openEditor(d.id); toast('Copie créée'); };

// Barre d'outils
$('#fStatus').append(...Object.entries(STATUSES).map(([v, t]) => el('option', { value: v, textContent: t })));
$('#fType').append(...Object.entries(TYPES).map(([v, t]) => el('option', { value: v, textContent: t })));
F('type').append(...Object.entries(TYPES).map(([v, t]) => el('option', { value: v, textContent: t })));
$('#fSort').append(...Object.entries(SORTS).map(([v, t]) => el('option', { value: v, textContent: 'Tri : ' + t })));
for (const id of ['#q', '#fStatus', '#fType', '#fSort']) $(id).addEventListener('input', renderList);
$('#new').onclick = () => openEditor();
$('#exportJson').onclick = () => download('warlike-sorties-' + today() + '.json', exportCatalog(items), 'application/json');
$('#exportCsv').onclick = () => download('warlike-pistes-' + today() + '.csv', '﻿' + toCSV(items), 'text/csv');
$('#importFile').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const r = importCatalog(localStorage, await f.text()); load(); render(); toast(r.added + ' ajoutée(s), ' + r.updated + ' mise(s) à jour'); } catch (err) { toast(err.message); } });
$('#prev').onclick = () => { month.setMonth(month.getMonth() - 1); renderCalendar(); };
$('#next').onclick = () => { month.setMonth(month.getMonth() + 1); renderCalendar(); };
addEventListener('keydown', e => { if (e.key === 'n' && !e.target.closest('input,textarea,select,dialog')) openEditor(); });

load(); render();
// Liens directs : #nouvelle ouvre une sortie vierge, #sortie=<id> ouvre une sortie existante
const h = decodeURIComponent(location.hash.slice(1));
if (h === 'nouvelle') openEditor(); else if (h.startsWith('sortie=') && items.some(x => x.id === h.slice(7))) openEditor(h.slice(7));
