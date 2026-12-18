# Règles du dépôt — WarLike Music Industry Center

## Ce dépôt

Un outil pour préparer ses sorties musicales avant de les confier à un distributeur : catalogue, pistes, codes ISRC, liste de contrôle, planning. Site statique : le dossier `public/` est publié tel quel. Les règles (`public/releases.mjs`, `public/planning.mjs`) sont testées sans navigateur.

## Avant de proposer un changement

```sh
npm test
```

## Interdit ici

- Présenter l'outil comme un distributeur, ou une sortie comme envoyée à une plateforme : il prépare, il ne distribue pas (WL-HONEST-001).
- Inventer ou attribuer un code ISRC, un UPC ou une date de sortie : ces codes viennent de l'utilisateur et de son organisme ; l'outil en vérifie seulement le format.
- Effacer ou réécrire les sorties enregistrées (WL-DATA-001). Clé : `warlike.releases.v1`.
- Mettre des artistes, titres ou pochettes réels dans les tests et les exemples.
- Placer un fichier du site hors de `public/` : c'est le seul dossier publié, `_headers` compris.
- Un script ou un style écrit dans la page, un `onclick="…"` ou une ressource d'un autre site : la politique est `script-src 'self'`, `style-src 'self'` (WL-WEB-004).

## Autorisations

- Travail sur branche dédiée ; cinq pull requests ouvertes au plus (WL-PR-005).
- Ouvrir une PR, fusionner, modifier `main`, déployer ou toucher à Cloudflare : autorisation explicite du propriétaire (WL-PR-006).

## Règles communes

Ce dépôt suit la bible de production WarLike (dépôt `WarLike-Bible-`). Quand les capacités changent, le README et la version changent dans la même PR (WL-WORK-004).
