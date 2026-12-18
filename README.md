# WarLike Music Industry Center

Préparer ses sorties musicales avant de les confier à un distributeur. Site statique : le dossier `public/` est publié tel quel.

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
- **Tri du catalogue** : date, titre, artiste, dernière modification ou contrôles restants.
- **Rétroplanning** indicatif autour de la date de sortie (masters, envoi au distributeur, annonce, rappel, sortie, bilan). Les délais réels dépendent du distributeur.
- **ISRC à la suite** : complète les ISRC vides à partir du dernier code valide, sans réutiliser un code du catalogue. À vérifier avant l’envoi : le centre n’attribue pas de codes officiels.
- **Doublons** : alerte quand un ISRC ou un UPC est déjà utilisé ailleurs dans le catalogue.
- **Parts égales** entre les ayants droit (ou les crédits), total exact de 100 %.
- **Simulation de répartition** d’un montant selon les parts ; rien n’est versé ni enregistré.
- **Fiche de sortie** en texte, copiée dans le presse-papiers (ou téléchargée si la copie est refusée).

## Limites honnêtes

Le catalogue est stocké dans le navigateur (`localStorage`, clé `warlike.releases.v1`, schéma `warlike.release.v2`). Les brouillons de la première version sont migrés automatiquement. Aucune donnée n’est envoyée à une plateforme : le centre ne distribue rien et « Sorti » est une indication manuelle. Les pochettes sont réduites à 600 × 600 px pour rester légères ; exportez régulièrement une copie JSON.

## Développement

`npm test` (Node 22+) vérifie la logique du catalogue et des aides (`public/planning.mjs`) : ISRC, UPC/EAN, durées, partages, migration v1 → v2, statuts, recherche, calendrier, exports et imports.

## Version et politique de sécurité

Version 0.1.0 (`package.json`). Le site est servi avec la politique de `public/_headers` : scripts et styles de ce site uniquement. `npm test` lance aussi `tests/policy.test.mjs`.
