# Mon année

Un tableau de bord personnel : semaine, journée, listes, objectifs, argent, photos.
Site statique (HTML, CSS, JavaScript, sans étape de build) posé sur une base Supabase.
Les données ne transitent qu'entre le navigateur et le projet Supabase, et la page
ne contacte aucun autre serveur : les polices sont hébergées avec le site.

Le titre affiche l'année en cours automatiquement : rien à modifier au passage d'une année.

## Lancer en local

    python3 -m http.server 8000

Puis <http://localhost:8000>.

## Recréer la base

Si le projet Supabase est perdu ou recréé :

1. Un projet dans une région européenne.
2. **SQL Editor > New query** : coller tout `schema.sql`, puis **Run**. Le script est rejouable.
3. **Authentication > Users > Add user** : un e-mail, un mot de passe solide, et cocher **Auto Confirm User**.
4. **Authentication > Sign In / Providers** : décocher **Allow new users to sign up**.
5. **Project Settings > API Keys** : reporter l'adresse du projet et la clé *publishable* dans `config.js`.
   Jamais la clé *secret* ni *service_role*.

## Mise en ligne

GitHub Pages : **Settings > Pages > Deploy from a branch > main / (root)**.
Puis, sur le téléphone, **⋮ > Ajouter à l'écran d'accueil**.

Le dépôt est public, les données ne le sont pas : la clé *publishable* ne donne accès à rien
sans le mot de passe du compte. La table applique la *row level security* ligne par ligne, le
rôle anonyme n'a aucun droit, et les inscriptions sont fermées.

## Entretien

- Un projet Supabase gratuit est mis en pause après une semaine sans activité ; il se relance
  depuis leur tableau de bord.
- Pas de sauvegarde automatique sur l'offre gratuite : **Ma sauvegarde > Télécharger** une fois
  par mois. Ces fichiers sont ignorés par git.
- Il faut du réseau pour ouvrir et enregistrer.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | La page : styles, structure et logique |
| `adaptateur.js` | Connexion, lecture, écriture et synchronisation Supabase |
| `config.js` | L'adresse et la clé publique du projet |
| `schema.sql` | Table, règles d'accès et espace photos |
| `supabase.js` | Bibliothèque supabase-js 2.120.0 (licence MIT) |
| `polices/` | Figtree, Gloock et Caveat, hébergées ici (licence SIL OFL) |

La page récupère ses services via `window.monApp.service('base' | 'photos' | 'telechargement')`,
défini en bas de `adaptateur.js`.
