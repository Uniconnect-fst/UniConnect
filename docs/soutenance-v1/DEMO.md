# Démonstration V1 — fiche de préparation (18 novembre)

Durée visée : **4 minutes** sur les 10 de présentation. Parcours du backlog, du début à la fin.

## La veille et le matin

1. `main` à jour sur tous les postes : la Pull Request des US d'Abidi et de l'interface est fusionnée, `npm install`, `npm test` vert.
2. Migrations Supabase appliquées (les 3 fichiers de `supabase/migrations/`, dont `20261116000000_reports.sql`).
3. `.env` rempli : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, clés Clerk, `ADMIN_EMAILS` (e-mail de l'administrateur de la démo).
4. Données propres : supprimer les clubs et annonces de test (« aaazzaza », « Grande promo !!! »), garder un jeu propre.
5. Lancer l'API et le front chacun dans sa fenêtre PowerShell :
   - `npm run dev -w @uniconnect/api`
   - `npm run start -w @uniconnect/web`
6. Ouvrir http://localhost:4200 et tester le parcours une fois en entier avant de passer.

## Comptes à préparer

| Rôle | Compte | Remarque |
|---|---|---|
| Administrateur | e-mail listé dans `ADMIN_EMAILS` | se connecter une fois avant la démo |
| Étudiant responsable | `responsable+clerk_test@example.com` | doit exister dans la base (une connexion suffit) |
| Étudiant | créé en direct : `etudiant1+clerk_test@example.com` | le code de vérification Clerk est `424242` |

Règle de mot de passe actuelle : 15 caractères minimum. Prévoir un mot de passe long et connu de l'équipe.

Utiliser trois profils de navigateur (ou fenêtres privées) pour ne pas se déconnecter à chaque changement de rôle.

## Déroulé (US en gras = critère d'acceptation à montrer)

| Min | Qui | Action | US |
|---|---|---|---|
| 0:00 | Administrateur | Administration, « Créer un club » : « Club Robotique », catégorie Tech, recherche et choix du responsable. L'adresse `/clubs/club-robotique` s'affiche. | **US17**, US02 |
| 0:45 | Étudiant | Créer un compte, code `424242`. Annuaire : taper « robot », filtrer « Tech », ouvrir la page du club. | **US01, US03**, US04 |
| 1:30 | Étudiant | « Rejoindre le club », message, envoyer. Le statut passe à « en attente ». | **US07** |
| 2:00 | Responsable | Gérer mon club : accepter la demande ; publier une annonce ; créer un événement de 30 places. | **US08, US10, US11** |
| 2:45 | Étudiant | Événements : ouvrir l'événement (places restantes, date limite), s'inscrire. Mon espace : club, demande acceptée, événement. | **US05, US12, US13** |
| 3:30 | Responsable | Liste des inscrits : nom, e-mail, 1 / 30. | **US14** |
| 3:50 | Au choix | Étudiant sur `/administration` : redirigé. Accueil : clubs les plus suivis. | US02, US06 |

## Si ça se passe mal

- **Clerk ne répond pas** : utiliser les comptes déjà connectés dans les profils de navigateur ; ne pas recréer de compte.
- **Page vide après un rechargement** : vérifier que l'API tourne sur le port 3000 (`http://localhost:3000/api/health`).
- **Un écran ne charge pas** : montrer le test automatique correspondant (`npm test`, 270 tests) et enchaîner sur l'étape suivante.

## Questions probables, réponses courtes

- *Pourquoi Express et Supabase plutôt que NestJS et Prisma ?* Plus simple à partager à quatre, base hébergée sans installation ; les règles métier restent dans une couche de services indépendante.
- *Comment empêchez-vous de dépasser la capacité ?* Fonction SQL unique qui verrouille la ligne de l'événement, contrôle les conditions et insère dans la même transaction.
- *Où sont vérifiés les droits ?* Une règle `can()` dans le paquet partagé, utilisée par l'API (refus 403) et par l'interface (liens affichés).
- *Qu'est-ce qui n'est pas fait ?* Rien de V1 ; la V2 compte 11 US restantes, calendrier sur la dernière diapositive.
