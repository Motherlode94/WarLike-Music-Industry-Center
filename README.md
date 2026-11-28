# WarLike Music Industry Center

Préparer ses sorties musicales avant de les confier à un distributeur : <https://warlike-music-industry-center.pages.dev/> (dossier `public/`, site statique).

## Ce que fait le centre

- **Catalogue** de singles, EP et albums : recherche (titre, artiste, label, ISRC), filtres par statut et par format, pochette, progression de la liste de contrôle.
- **Pistes** : ordre modifiable, titre, ISRC vérifié (format `CC-XXX-AA-NNNNN`), durée (`3:24`), mention explicite, durée totale.
- **UPC / EAN** vérifié avec son chiffre de contrôle.
- **Crédits** (artiste principal, featuring, auteur, compositeur, producteur, mixage, mastering…) et **partages de droits** avec jauge : le total doit faire 100 %.
- **Liste de contrôle** avant sortie : date, pochette, nombre de pistes selon le format, titres et durées, ISRC, UPC, crédits, partages.
- **Statuts** : Brouillon → Prêt → Planifié → Sorti. « Prêt » exige une liste de contrôle complète, « Planifié » une date future, « Sorti » une date passée.
- **Vue d’ensemble et calendrier** : compteurs, prochaine sortie avec compte à rebours, calendrier mensuel, liste « À venir ».
- **Exports** : JSON complet (réimportable, fusion par identifiant) et CSV des pistes pour un distributeur ou un tableur.
- Liens directs : `#nouvelle` et `#sortie=<id>`.

## Limites honnêtes

Le catalogue est stocké dans le navigateur (`localStorage`, clé `warlike.releases.v1`, schéma `warlike.release.v2`). Les brouillons de la première version sont migrés automatiquement. Aucune donnée n’est envoyée à une plateforme : le centre ne distribue rien et « Sorti » est une indication manuelle. Les pochettes sont réduites à 600 × 600 px pour rester légères ; exportez régulièrement une copie JSON.

## Développement

`npm test` (Node 22+) vérifie la logique du catalogue : ISRC, UPC/EAN, durées, partages, migration v1 → v2, statuts, recherche, calendrier, exports et imports.
