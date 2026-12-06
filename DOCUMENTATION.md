# EpilobeAI — Documentation du projet (PFE)

## 1. Contexte

**Titre du sujet de stage** : Développement d'une solution intelligente d'optimisation et de planification des tournées de transport adapté.

**Structure d'accueil** : EPILOBE – Transport Adapté, 8 Allée des Palombes, 77185 Lognes ([www.epilobe.fr](https://www.epilobe.fr))

**Tuteur entreprise** : Hatem Berriche, Gérant et Chef de projet innovation

**Contexte métier** : EPILOBE est une entreprise francilienne spécialisée dans le transport adapté de personnes en situation de handicap et le transport professionnel pour les administrations. L'entreprise dispose déjà d'un outil interne de gestion (EpitTrack, ASP.NET Core MVC + PostgreSQL) et de **10 années de données historiques de courses**.

**Objectif du stage** : développer un prototype fonctionnel d'un **moteur de planification assisté par intelligence artificielle**, combinant optimisation combinatoire (Google OR-Tools) et machine learning, exposé derrière une interface web moderne.

## 2. Missions du stage

1. Analyse fonctionnelle (étude de l'existant EpitTrack, des besoins métier, des données historiques).
2. Développement back-end en .NET Core (API REST).
3. Développement IA / Machine Learning (Python — exploitation des 10 ans d'historique).
4. Interface (front-end React) et automatisation.
5. Tests et évaluation sur données réelles.

## 3. Architecture cible

Le projet est un **nouveau développement séparé** d'EpitTrack (pas une modification en place). Seules certaines parties de la logique métier d'EpitTrack sont réutilisées comme base de départ (portées et adaptées, pas copiées telles quelles) :
- le modèle de données courses / chauffeurs / planification,
- la logique d'optimisation (`PlanningOptimizationService`, solveur OR-Tools),
- les règles de disponibilité chauffeur (`DriverAvailabilityRules`).

```
PFEesprit/
├── backend/                 → API REST .NET (C#)
│   └── EpilobeAI.Api/
│       ├── Controllers/     → Endpoints REST (JSON)
│       ├── Data/            → AppDbContext (EF Core)
│       ├── appsettings.json → Config + chaîne de connexion PostgreSQL
│       └── Program.cs       → Point d'entrée, config des services (EF Core, CORS, Swagger)
├── frontend/                → Application React (Vite)
│   └── src/
│       ├── layout/          → Layout.jsx (sidebar + navbar façon AdminLTE) + Layout.css
│       ├── context/         → SearchContext.jsx (barre de recherche contextuelle par page)
│       ├── components/      → Icons.jsx (icônes SVG inline), ScrollableTable.jsx (barre de défilement horizontale personnalisée avec flèches), Pagination.jsx (barre de pagination réutilisable), Loader.jsx (spinner de chargement)
│       ├── hooks/           → usePagination.js (pagination client-side générique : page, taille de page, découpage des données)
│       ├── pages/           → DashboardPage, PlanningListPage, PlanningGererPage, ChauffeursPage, ClientsPage, ContactsPage, CoursesPage, HistoriquePage, ContactPage
│       ├── api.js           → Centralise tous les appels fetch vers l'API .NET
│       ├── ui.css           → Styles réutilisables (card, table, badge, btn, stat-card) façon AdminLTE/Bootstrap
│       └── App.jsx          → Routing (react-router-dom)
└── ml/                      → (à créer, étape 2) Python — analyse historique + modèles ML
```

### Backend (.NET 8 Web API)
- **ASP.NET Core Web API** — architecture REST pure (contrairement à EpitTrack qui est MVC/Razor server-rendered), pour être consommée par le frontend React via JSON.
- **Entity Framework Core** + **Npgsql** — accès à la base PostgreSQL.
- **Swashbuckle (Swagger)** — documentation/test interactif de l'API sur `/swagger`.
- **CORS** configuré pour autoriser le frontend React (`http://localhost:5173`).
- Base de données : `epilobe` (PostgreSQL local — **la même base que celle utilisée par EpitTrack**, partagée entre les deux applications).
- **Authentification JWT + rôles** : table `db_utilisateur` (mot de passe hashé avec BCrypt), `POST /api/Auth/register` et `/login` (endpoints publics). **3 rôles** : `Admin`, `Planificateur` (accès complet), `EnAttente` (aucun accès, en attente d'approbation). Le tout premier compte créé sur le système devient automatiquement Admin ; tous les suivants naissent `EnAttente`. Tous les endpoints de données nécessitent `Admin,Planificateur` (un compte `EnAttente` reçoit 403). `UsersController` (`GET /api/Users`, `PUT /api/Users/{id}/role`, `DELETE /api/Users/{id}`) réservé à `Admin`, avec protection anti-auto-modification/suppression de son propre compte. Token valable 8h (`appsettings.json` → section `Jwt`) — **un changement de rôle ne s'applique qu'après reconnexion** (le token JWT porte le rôle au moment de l'émission, pas de revalidation live).

### Frontend (React + Vite)
- Application React (Vite) avec `react-router-dom` pour la navigation.
- **Design "produit SaaS"** (refonte complète) : palette indigo/slate professionnelle (`--primary: #4F46E5`, sidebar `#111827`, surfaces neutres), police **Inter** (Google Fonts), composants avec ombres douces à plusieurs niveaux (`--shadow-sm/md/lg`). Pas de dépendance jQuery/Bootstrap JS — composants React natifs.
- **Animations** : entrée en fondu des pages/cartes/stat-cards au chargement (`fadeInUp`, décalées en cascade sur le tableau de bord), boutons avec effet de survol (légère élévation + assombrissement), sidebar avec indicateur actif animé (barre latérale) et glissement au survol, navbar avec flou d'arrière-plan (`backdrop-filter`), champ de recherche avec halo au focus, spinner de chargement (`Loader.jsx`) à la place du texte statique.
- **Navbar** : lien Accueil, lien Contact (infos EPILOBE/tuteur), et une **barre de recherche contextuelle** (`SearchContext` + hook `usePageSearch(placeholder)`) — chaque page déclare son propre placeholder et filtre ses propres données selon la saisie ; la recherche se réinitialise au changement de page.
- Pages : **Tableau de bord** (stats + planification du jour + aperçu chauffeurs/clients), **Planning** (liste + gestion/affectation), **Courses** (table active `db_courses`, courses pas encore rattachées à une planification), **Chauffeurs** (affiche les dossiers RH `db_chauffeur_dossier`, 16 colonnes : identité, partenaire, coordonnées complètes, voiture, présence Visualimo, contrat, permis), **Clients** (vraie table `db_client`, import EPILOBE — voir §Backend), **Contacts** (`db_contact`), **Historique** (archive `db_courses_historique`, recherche server-side), **Contact** (page statique infos EPILOBE, distincte de la page Contacts).
- Tous les appels HTTP passent par `src/api.js`, qui centralise l'URL de l'API (`http://localhost:5190`) et attache automatiquement le token JWT (`Authorization: Bearer ...`) à chaque requête.
- **Authentification** : pages `/login` et `/register` (hors layout principal), `AuthContext` (token + utilisateur + rôle en `localStorage`), `ProtectedRoute` qui redirige vers `/login` si non connecté. Nom de l'utilisateur + bouton déconnexion dans la navbar. Une session expirée (401) déconnecte automatiquement.
- **Gestion des rôles** : page `/utilisateurs` (`UsersPage.jsx`), lien "Utilisateurs" dans la sidebar **visible uniquement pour l'Admin** (`isAdmin` dans `AuthContext`), route protégée en plus par `AdminRoute` (redirige un non-admin vers `/`). Écran dédié `PendingApprovalPage` affiché à la place du dashboard pour tout compte au rôle `EnAttente`. Les comptes en attente apparaissent en tête de page avec un choix de rôle (Planificateur ou Admin) et deux boutons : **Accepter** (attribue le rôle) et **Refuser** (supprime le compte après confirmation). Le rôle `Visiteur` (lecture seule) a été supprimé en 2026-12.
- **Réinitialisation de mot de passe (Admin)** : bouton « Réinitialiser le mot de passe » sur chaque compte de la page `/utilisateurs` → `PUT /api/Users/{id}/reset-password` (Admin uniquement), l'Admin saisit un **nouveau** mot de passe qui remplace le hash BCrypt existant. Il n'existe **aucun moyen de consulter le mot de passe d'origine d'un utilisateur** (BCrypt est un hachage à sens unique, y compris pour l'Admin) — c'est un choix de sécurité délibéré et non négociable, la réinitialisation est la seule alternative légitime.
- **Politique de mot de passe** : tout mot de passe (inscription, réinitialisation par l'Admin, ou changement par l'utilisateur lui-même) doit contenir au moins 7 caractères, une minuscule, une majuscule, un chiffre et un caractère spécial parmi `* @ - + =`. Règle centralisée côté backend dans `Services/PasswordPolicy.cs` (regex partagée, réutilisée par `AuthController.Register`, `UsersController.ResetPassword`, `AuthController.ReinitialiserMotDePasse` et `ProfilController.ChangerMotDePasse`) et dupliquée côté frontend dans `src/utils/passwordPolicy.js` pour la validation immédiate. Le mot de passe est toujours haché avec **BCrypt** avant stockage (jamais en clair) — c'est le "cryptage" déjà en place.
- **Mot de passe oublié (self-service par email)** : `POST /api/Auth/mot-de-passe-oublie` (email → génère un token aléatoire à usage unique valable 1h, stocké dans `db_utilisateur.reset_token`/`reset_token_expiration`, envoyé par email via `Services/EmailService.cs`) et `POST /api/Auth/reinitialiser-mot-de-passe` (token + nouveau mot de passe). Réponse volontairement identique que l'email existe ou non (anti-énumération de comptes). Pages `/mot-de-passe-oublie` et `/reinitialiser-mot-de-passe` (publiques, hors `ProtectedRoute`), lien "Mot de passe oublié ?" sur la page de connexion et sur la page profil (section mot de passe repliée par défaut derrière la phrase cliquable "Vous voulez modifier votre mot de passe ?"). **`EmailService` nécessite de vrais identifiants SMTP** (section `Smtp` dans `appsettings.Development.json` — Host/Port/User/Password/From, ex. Gmail + mot de passe d'application) pour envoyer un vrai email ; sans ça, il journalise le lien complet dans la console du backend au lieu d'échouer (mode dégradé pratique pour le développement local, mais **à configurer avec de vrais identifiants avant la soutenance/démo** si cette fonctionnalité doit être montrée en fonctionnement réel).
- **Profil personnel** (`ProfilController.cs`, route `/api/Profil`, `[Authorize]` sans restriction de rôle) : `GET` (ses propres infos), `PUT` (nom/email/adresse/téléphone), `PUT /mot-de-passe` (vérifie l'ancien mot de passe via BCrypt avant de le changer, contrairement à la réinitialisation Admin qui ne le demande pas), `POST /photo` (upload JPG/PNG/WEBP, 3 Mo max, stocké dans `wwwroot/uploads/avatars/` et servi via `app.UseStaticFiles()`). Colonnes `adresse`, `telephone`, `photo_url` ajoutées à `db_utilisateur` (migration `AddProfilFields`, toutes nullable). Côté frontend : cliquer sur le nom dans la navbar ouvre un **popover** (`ProfileMenu.jsx` — pas une page dédiée) avec photo/nom/email/rôle, et un bouton "Modifier mon profil" qui mène vers la vraie page d'édition `/profil/modifier` (`EditProfilePage.jsx`, design dédié dans `EditProfilePage.css`) : en-tête centré avec bannière dégradée + avatar superposé (bouton caméra pour changer la photo directement dessus), informations en grille 2 colonnes, section mot de passe façon "réglages" (icône + libellé + chevron) qui se déplie au clic.
- **Afficher/masquer le mot de passe** : composant réutilisable `components/PasswordInput.jsx` (bascule `type="password"`/`type="text"` + icône œil `IconEye`/`IconEyeOff`), utilisé sur les pages Connexion et Inscription.

### Partie IA/ML (étape 2 — démarrée le 2026-08-27)
- **Contexte réel clarifié** : aujourd'hui, le planificateur exporte chaque jour un CSV depuis **Wayplan** (outil externe utilisé pour le dispatch, ~90 missions/jour) et affecte chaque course à un chauffeur **manuellement** — processus long. Objectif : automatiser cette affectation avec IA/optimisation, en gardant la possibilité de modification manuelle par le planificateur.
- **Ce n'est pas du Machine Learning classique** pour les deux besoins principaux, et c'est assumé/documenté ainsi (voir échange avec l'utilisateur) :
  - *Chauffeur le plus proche* → un problème de **recherche opérationnelle** (Google **OR-Tools**, cité explicitement dans le sujet du stage), pas un modèle qui apprend.
  - *Détection de courses récurrentes* → **analyse de motifs** dans l'historique (regroupement client/jour/heure), pas un modèle entraîné non plus.
  - Un vrai volet ML (ex : prédiction de durée de trajet) pourra s'ajouter par la suite en complément.
- **Architecture retenue** : un vrai **service Python séparé** (FastAPI + OR-Tools + pandas), appelé en HTTP/JSON par le backend .NET — plus proche de ce qui est attendu pour le sujet de PFE qu'une implémentation simplifiée directement en C#.
- **Géocodage** : **Nominatim (OpenStreetMap)** retenu — gratuit, sans carte bancaire ni clé API à gérer (contrairement à Google Maps Geocoding qui demande un compte facturable dès l'activation).
- **Table `db_mission`** (nouvelle, 2026-08-27) : import des vrais exports Wayplan (`dotnet run -- import-missions <chemin>`, encodage **UTF-8** — pas cp1252 comme les précédents exports EPILOBE). Pas de colonne chauffeur — ces fichiers ne contiennent que les **demandes**, pas les affectations. **Import robuste par nom de colonne** (pas position) : deux formats d'export réels déjà rencontrés avec des colonnes différentes selon ce que le planificateur choisit à l'export —
  - Format "simple" (13 col.) : statut, client, date, passagers, heure début, adresses, prix TTC/HT, libellé, dossier, n° facture, référence client (contient parfois une description de récurrence en texte libre, ex: "Dimanches 2 et 16 août 2026")
  - Format "détaillé" (20 col.) : en plus, numéro de mission unique + version, heure fin, début/fin de service réels, Pax, itinéraire détaillé, **kilométrage réel parcouru** (km début/fin), note au chauffeur, type de véhicule

  `source_id` : utilise le numéro de mission réel quand disponible (format détaillé) ; sinon hash SHA256 de dossier+date+heure+adresses (format simple, qui n'a pas d'identifiant unique par ligne). Import idempotent + `purge-missions`. **Deux imports réels réussis, 5674 missions au total** : 2774 (août 2026, format simple, dont 124 "En attente d'attribution" = le pool à affecter) + 2900 (juillet 2026, format détaillé, dont 1013 avec kilométrage réel enregistré — utile pour calibrer plus tard les distances calculées par géocodage). Note qualité données : certaines apostrophes typographiques apparaissent en `?` dans les fichiers source Wayplan eux-mêmes (vérifié sur les octets bruts, pas un bug d'import) — perte déjà présente à la source, non récupérable.
- **Import massif "export_fusionné", 2026-09-25** : fichier de 68 Mo fourni par l'utilisateur, colonnes en plus des imports précédents — **chauffeur réellement affecté** (prénom/nom), **voiture**, **partenaire** — ajoutées à `db_mission`. `MissionImportService` reste inchangé dans sa logique (déjà robuste par nom de colonne), juste étendu avec ces 4 nouveaux champs. Migration `AddMissionChauffeur` (colonnes seules). **58 068 nouvelles missions importées** (8933 déjà présentes correctement ignorées, dédoublonnage confirmé) — **total : 63 742 missions réelles, du 2023-01-01 au 2026-08-31** (3,5 ans d'historique), dont 38 235 avec chauffeur connu. Base solide pour l'analyse de motifs récurrents et le futur "chauffeur habituel".
- **Page "Historique de planification" créée, 2026-09-25** : nouvelle route `/historique-planification`, lien sidebar (icône graphique en barres), visible par Admin/Planificateur (comme les autres pages de données). `MissionsController.cs` (`GET /api/Missions?search=&dateDebut=&dateFin=`, recherche sur client/passagers/chauffeur/adresses, plafonné à 1000 résultats les plus récents). Frontend `HistoriquePlanificationPage.jsx` sur le modèle de `HistoriquePage.jsx` : tableau avec statut, date, horaires, client, passagers, adresses, **chauffeur/voiture/partenaire**, prix, dossier — pagination + recherche contextuelle réutilisées. Testé de bout en bout dans le navigateur : 1000 résultats / 40 pages affichés, recherche par nom de chauffeur ("GALOU") filtre correctement et affiche la bonne colonne.
- **Reste à faire** : géocodage des adresses (Nominatim), service Python OR-Tools pour l'affectation optimale (avec priorité au chauffeur habituel pour les courses récurrentes), endpoint .NET faisant le lien, UI de suggestion/validation dans la page Planning existante.

## 4. Prérequis techniques

- .NET SDK 8.0 (LTS)
- Node.js + npm
- PostgreSQL (local), base `epilobe` (déjà créée pour EpitTrack, réutilisée ici)
- (Étape 2) Python 3.x

## 5. Lancer le projet en local

**Backend** :
```bash
cd backend/EpilobeAI.Api
dotnet run --launch-profile https
```
Swagger disponible sur `https://localhost:7194/swagger` (le frontend appelle ce port HTTPS ; ne lancer le backend qu'à un seul endroit, Visual Studio **ou** `dotnet run`).

**Frontend** :
```bash
cd frontend
npm run dev
```
Application disponible sur `http://localhost:5173`.

**Conteneurisé (Docker Compose)** — les 4 services (frontend, backend, service IA, base de données) d'un coup :
```bash
docker compose up -d
```
Disponible sur `http://localhost:5173` (ou `http://epilobeai.local` si la ligne `127.0.0.1 epilobeai.local` a été ajoutée au fichier `hosts`).

**Kubernetes (2026-12)** — déploiement local "production-like", voir §7.

## 6. État d'avancement

- [x] Squelette backend (.NET 8 Web API + EF Core + PostgreSQL + Swagger + CORS)
- [x] Squelette frontend (React + Vite)
- [x] Connexion configurée sur la base `epilobe` existante (partagée avec EpitTrack)
- [x] Modèle de données porté depuis EpitTrack (`Chauffeur`, `Course`, `Planif`, `Planification`, `Preplanif`, `Indisponibilite`, `CourseDeReference`), mappé sur les tables `db_*` existantes
- [x] Endpoints API CRUD pour les 7 entités + `POST /api/Planifications/{id}/affecter/{idChauffeur}` et `/desaffecter` (équivalent simplifié d'`Affect_chauff`/`Desaffecter` dans EpitTrack, sans le verrou OR-Tools)
- [x] Frontend React connecté à l'API (pages Planning + Chauffeurs, style AdminLTE, testé en conditions réelles dans le navigateur)
- [x] Entité/table `CourseHistorique` (`db_courses_historique`) portée depuis EpitTrack + endpoint `GET /api/CoursesHistorique` (recherche + filtre par dates)
- [x] Pages Tableau de bord, Clients, Courses, Historique, Contact + recherche contextuelle dans la navbar
- [x] Vraie table `db_client` (nouvelle, propre à ce projet — n'existe pas dans EpitTrack), première migration EF Core du projet (`InitialClientTable`, réduite à la main pour ne créer que cette table), CRUD complet + recherche via `ClientsController`
- [x] Import CSV réel : **1519 clients** importés depuis l'export EPILOBE (`dotnet run -- import-clients <chemin>`, encodage Windows-1252, voir `Services/ClientImportService.cs`)
- [x] Colonne `fonction` ajoutée à `db_client` (rôle du contact chez le client, ex: "Directeur") + colonne `email` affichée dans la page Clients (vides pour l'instant, le fichier source EPILOBE ne les contenait pas — remplissables manuellement via l'API)
- [x] Vraie table `db_contact` (personnes physiques liées à un client, FK `id_client` résolue par correspondance de nom) : **813 contacts importés** depuis l'export EPILOBE (`dotnet run -- import-contacts <chemin>`), les 1155 comptes anonymisés ("ANONYME000xxx") exclus à la demande de l'utilisateur. Page Contacts + endpoint `GET /api/Contacts` (recherche). Import idempotent (basé sur l'`Id` source, ne duplique pas au ré-import) et `dotnet run -- purge-contacts` pour vider la table si besoin.
- [x] Vraie table `db_chauffeur_dossier` (dossier RH/administratif du chauffeur : identité, pièces justificatives, contrat — 59 colonnes, distinct de `db_chauffeur` qui reste la table opérationnelle de dispatch partagée avec EpitTrack) : **240 dossiers importés** (`dotnet run -- import-chauffeurs <chemin>`, `purge-chauffeur-dossiers` pour vider). Résolution par nom vers `db_chauffeur` (actuellement vide côté EpitTrack, donc aucune correspondance pour l'instant — normal). **Affichée directement dans la page Chauffeurs** (pas de page séparée), 16 colonnes dont le nom du partenaire tel quel (pas de simplification Oui/Non), coordonnées complètes, voiture, présence Visualimo + endpoint `GET /api/ChauffeurDossiers`.
- [x] Barre de défilement horizontale personnalisée (`ScrollableTable.jsx`) sur tous les tableaux : flèches gauche/droite cliquables + curseur de position, remplace le scroll natif du navigateur (souvent peu visible), tableaux resserrés (police/lignes plus compactes) pour limiter le défilement nécessaire
- [x] Pagination côté client (`usePagination` + `Pagination.jsx`) sur les 7 tableaux de données (25/50/100 par page, sélecteur + navigation « ‹ page ›  »), réinitialisée automatiquement à la page 1 quand la recherche change
- [x] Refonte visuelle complète : palette indigo/slate professionnelle, police Inter, animations (fadeInUp, hover, sidebar, backdrop-blur navbar), spinner de chargement, icônes sur les stat-cards
- [x] **Authentification** (inscription/connexion) : JWT + BCrypt côté backend, table `db_utilisateur`, tous les controllers protégés par `[Authorize]` ; côté frontend, pages Login/Register, `AuthContext`, `ProtectedRoute`, token attaché automatiquement à chaque appel API, déconnexion automatique si session expirée (401). Testé de bout en bout : inscription, connexion, accès bloqué sans token (401), accès autorisé avec token, déconnexion, doublon d'email détecté.
- [x] **Gestion des rôles (Admin/Planificateur/EnAttente)** : premier compte = Admin auto, les suivants restent `EnAttente` jusqu'à attribution manuelle par un Admin (page `/utilisateurs`, visible seulement pour lui). `Planificateur` = accès complet sauf gestion des comptes. Protection anti-auto-modification/suppression de son propre compte Admin. Testé de bout en bout : inscription → EnAttente → écran d'attente dédié → Admin attribue le rôle → reconnexion → accès conforme au rôle (403 sur toutes les données tant que le compte est `EnAttente`, vérifié via API et UI), lien Admin et route `/utilisateurs` bien inaccessibles pour les autres rôles.
- [x] **Réinitialisation de mot de passe par l'Admin** : `PUT /api/Users/{id}/reset-password` + bouton dédié sur `/utilisateurs`. Testé de bout en bout via API : réinitialisation du mot de passe d'un compte `Planificateur`, connexion avec l'ancien mot de passe refusée (401), connexion avec le nouveau acceptée.
- [x] **Politique de complexité du mot de passe** (7 car. min., 1 minuscule, 1 majuscule, 1 chiffre, 1 caractère spécial `* @ - + =`) appliquée à l'inscription et à la réinitialisation admin, validée côté backend (`PasswordPolicy.cs`) et côté frontend (validation immédiate + message d'erreur). Testé via API : mot de passe faible rejeté (400) sur les deux endpoints, mot de passe conforme accepté.
- [x] **Profil personnel** : popover au clic sur le nom (navbar) + page dédiée `/profil/modifier` pour changer nom/email/adresse/téléphone/photo/mot de passe (avec vérification de l'ancien mot de passe, contrairement à la réinitialisation Admin). `ProfilController.cs`, colonnes `adresse`/`telephone`/`photo_url` ajoutées à `db_utilisateur`. Testé de bout en bout via API et navigateur : modification des infos persistée après rechargement, changement de mot de passe (ancien refusé ensuite, nouveau accepté), upload de photo (fichier stocké et servi correctement, affiché dans la navbar).
- [x] **Mot de passe oublié par email** : `POST /api/Auth/mot-de-passe-oublie` + `POST /api/Auth/reinitialiser-mot-de-passe`, pages publiques `/mot-de-passe-oublie` et `/reinitialiser-mot-de-passe`, liens sur la page de connexion et sur la page profil. Testé de bout en bout via API et navigateur : token généré et journalisé (mode dégradé sans SMTP configuré), réinitialisation avec le token fonctionne, ancien mot de passe accepté ensuite en connexion, token rejeté à la deuxième utilisation (usage unique).
- [x] **Redirection systématique vers le Tableau de bord après connexion** : avant, si une session expirait sur une page précise, la reconnexion y ramenait directement (`location.state.from`) ; maintenant `LoginPage.jsx` redirige toujours vers `/`, quelle que soit la page qui a déclenché la demande de connexion. Testé : accès direct à `/notes` sans être connecté → redirigé vers `/login` → connexion → atterrit bien sur `/` (Tableau de bord).
- [x] **Badge de notifications non lues sur "Notes internes"** : compteur synchronisé côté serveur (colonne `notes_dernier_vu` sur `db_utilisateur`), pas juste local au navigateur — reste cohérent si tu changes d'appareil. `GET /api/Notes/compteur` (nombre de messages créés après ta dernière visite, en excluant tes propres messages) et `POST /api/Notes/vu` (marque "maintenant" comme dernière visite). Frontend : `NotesUnreadContext.jsx` sonde le compteur toutes les 8s pour tout utilisateur `canWrite`, badge rouge affiché sur le lien sidebar (`9+` au-delà de 9), remis à zéro instantanément à l'ouverture de `/notes`. Testé de bout en bout : un Planificateur poste un message → le badge apparaît côté Admin → disparaît en ouvrant la page.
- [x] **Modification de message dans les Notes internes** : bouton crayon à côté de la corbeille (survol de la bulle), édition inline (Entrée pour valider, Échap pour annuler). `PUT /api/Notes/{id}` — **réservé à l'auteur du message uniquement**, contrairement à la suppression qui reste ouverte à l'Admin (modérer le contenu de quelqu'un d'autre serait trompeur, alors que le retirer ne l'est pas). Un message modifié affiche un indicateur "· modifié" à côté de l'heure (colonne `date_modification`), comme dans une vraie messagerie. Testé de bout en bout via API et interface : modification réussie, badge "modifié" affiché correctement.
- [x] **Pièces jointes dans les Notes internes** : bouton trombone dans le chat pour envoyer un fichier (PDF, Word, Excel, PowerPoint, CSV, TXT — 15 Mo max), avec ou sans message texte associé. `POST /api/Notes/fichier` (multipart, `IFormFile` + `contenu` optionnel), stockage dans `wwwroot/uploads/notes/` (nom généré en GUID, comme la photo de profil), colonnes `fichier_url`/`fichier_nom`/`fichier_taille` ajoutées à `db_note`. La suppression d'un message avec pièce jointe efface aussi le fichier physique sur le disque. Testé de bout en bout : upload via API et via l'interface (bouton trombone), fichier téléchargeable, suppression confirmée (fichier physique bien effacé du dossier).
- [x] **Notes internes (chat Admin/Planificateur)** : page dédiée `/notes` (lien "Notes internes" dans la sidebar, visible uniquement pour `Admin`/`Planificateur` via `canWrite`), route protégée en plus par `CanWriteRoute` (redirige vers `/` tout rôle sans droit d'écriture, même en accès direct par URL). Table `db_note` (auteur, nom/email de l'auteur dupliqués sur le message pour rester lisible même si le compte est supprimé plus tard, contenu, date). `NotesController.cs` (`[Authorize(Roles = "Admin,Planificateur")]`) : `GET /api/Notes` (200 derniers messages), `POST /api/Notes`, `DELETE /api/Notes/{id}` (auteur du message ou Admin uniquement). Frontend `NotesPanel.jsx` (réutilisé dans `NotesPage.jsx`) : liste façon bulles de chat (messages "Toi" alignés à droite), rafraîchissement automatique toutes les 5s, Entrée pour envoyer (Maj+Entrée pour une nouvelle ligne), suppression au survol. Initialement affiché en widget sur le Tableau de bord, déplacé vers sa propre page suite à la demande d'un accès dédié via la sidebar. Testé de bout en bout : envoi/suppression en direct dans le navigateur, `403 Forbidden` confirmé pour un compte `EnAttente` essayant d'appeler `GET /api/Notes`.
- [x] Import de vraies demandes de courses (`db_mission`, export Wayplan — voir §Partie IA/ML) ; les tables opérationnelles historiques `db_chauffeur`/`db_courses`/`db_courses_historique` (héritées d'EpitTrack) restent vides, `db_mission` les remplace comme source de données réelles pour ce projet
- [x] **Refonte des tableaux et filtres d'affichage (2026-11)** : pagination numérotée réutilisable (`Pagination.jsx`, `utils/pagination.js`), tableau Chauffeurs compact gardant les 16 colonnes visibles, séparateurs verticaux, en-têtes indigo (palette du template) avec bordures de 1 px uniformes, sidebar regroupée par sections. Sur **Chauffeurs, Clients et Contacts** : barre de filtres (`FilterBar.jsx`, filtres purs testés dans `utils/filtres.js` / `utils/chauffeurFiltres.js`) et sélecteur de colonnes affichées (`ColumnPicker.jsx`, mémorisé dans `localStorage`). Tests unitaires Vitest (41 tests).
- [x] **Statistiques et courbes sur « Historique de planification » (2026-11)** : bouton « Générer statistiques et courbes » qui déroule un panneau (`StatistiquesMissions.jsx`, chargé à la demande car Recharts est lourd). API `GET /api/Missions/statistiques?dateDebut=&dateFin=&granularite=mois|jour` (`MissionsController.GetStatistiques`) : une seule requête SQL groupée par jour, puis agrégation en mémoire — renvoie totaux, annulées + taux, CA TTC, panier moyen, évolution par mois/jour, répartition par jour de semaine et par heure de départ (hors annulées), top 10 clients et top 10 chauffeurs. Période et regroupement réglables. **Cartes KPI cliquables** (Missions, CA, En attente, En cours, Terminées, Annulées) : le même endpoint accepte `statuts=` (répétable) et calcule alors tous les graphiques sur les seuls statuts de la catégorie, avec `totalPeriode` (part en %) et `parStatut` (répartition par statut brut) ; le regroupement des statuts en catégories reste côté frontend (`utils/missionStatut.js`). Testé sur les vraies données (131 057 missions, 6,38 M€ TTC) et sur une période filtrée (juillet 2026, par jour).
- [x] **Import de fichiers CSV depuis la page Planning (2026-11)** : zone « Importer des fichiers CSV » (glisser-déposer ou « Parcourir », plusieurs fichiers envoyés l'un après l'autre) visible pour Admin/Planificateur. `POST /api/Missions/import` (multipart, champ `fichier`, `.csv` uniquement, 150 Mo max) réutilise `MissionImportService` (lecture par nom de colonne, UTF-8 avec ou sans BOM, séparateur `;`) : ajoute les nouvelles missions, ignore celles déjà présentes (ré-envoyer un fichier est sans danger) et renvoie `added`, `alreadyPresent`, `ignorees`, la période ajoutée et le nombre de courses « En attente d'attribution » (le pool à planifier). Fichier non reconnu (colonne `Date` absente) ou mauvaise extension → 400 avec message clair ; 401 sans connexion, 403 pour un compte en attente. Remplace l'import en ligne de commande pour l'usage courant (`dotnet run -- import-missions` reste disponible). Testé via API et interface (glisser-déposer, fichier refusé, doublons).
- [x] **Photos de visage pour le futur Face ID (2026-11)** — préparation de la reconnaissance faciale (le service Python/IA reste à faire). Section « Reconnaissance faciale (Face ID) » sur `/profil/modifier` : photos prises à la **caméra** (ovale de cadrage, capture JPEG réduite à 720 px) ou **importées** (JPG/PNG/WEBP, 3 Mo), **5 photos max** par utilisateur, **consentement explicite** obligatoire à chaque ajout (date enregistrée), suppression d'une photo ou de toutes (retrait du consentement). Table `db_utilisateur_visage` (migration `AddVisagesUtilisateur`, FK en cascade vers `db_utilisateur`). Endpoints `GET/POST/DELETE /api/Profil/visages` et `GET /api/Profil/visages/{id}/image` (`VisagesController.cs`) : chacun ne voit et ne gère que **ses** photos (aucun accès Admin — donnée biométrique ; autrui = 404). Le vrai format de l'image est vérifié sur les octets (pas sur l'extension). **Stockage privé** dans `backend/EpilobeAI.Api/App_Data/visages/{id_utilisateur}/` — hors `wwwroot`, donc jamais servi par URL, et ajouté au `.gitignore` ; les fichiers sont effacés avec le compte. Le futur service Python lira ce dossier / cette table pour calculer les empreintes faciales. À prévoir avant une vraie mise en service : durée de conservation, mention RGPD (donnée biométrique sensible) et détection de vivacité (anti-photo).
- [x] **Face ID — niveau 1 : reconnaissance faciale par IA (2026-11)**. Décision : niveau 3 visé (1 → 2 → 3), connexion **email + visage** (vérification 1:1). Service Python `ai-service/` (FastAPI, InsightFace : détection SCRFD + empreinte ArcFace 512 dimensions, ONNX Runtime) ; routes `/health`, `/v1/face/embed`, `/v1/face/verify` protégées par clé d'API partagée, sans état, 13 tests `pytest` (même personne reconnue malgré une autre prise de vue, personnes différentes rejetées, erreurs explicites). Côté .NET : `FaceIdService` (client HTTP), `EmpreinteProtection` (empreintes chiffrées **AES-256-GCM**, id utilisateur lié aux données authentifiées), migration `AddEmpreinteVisage`. Chaque photo ajoutée au profil est analysée par l'IA (un seul visage net, sinon refus avec la raison) ; **Face ID activé dès 3 photos exploitables**. `POST /api/Auth/login-visage` (email + photo) : même refus que le compte existe ou non (anti-énumération). Frontend : bouton « Se connecter avec le visage (Face ID) » sur la page de connexion (`FaceLogin`), statut Face ID sur le profil, hook `useCamera` partagé. Testé de bout en bout (API et interface) : visage reconnu → connexion, intrus / email inconnu → même refus 401, photo sans visage → 422. Correction au passage : un mot de passe faux affichait « Session expirée » au lieu du vrai message. **Enregistrement guidé (2026-11)** : assistant « Configurer Face ID pas à pas » sur le profil (`GuideEnrolement`), comme sur un téléphone — introduction avec conseils et consentement, puis 5 étapes (de face, gauche, droite, menton levé, baissé) avec flèche animée, compte à rebours de 3 s et capture automatique. Le service IA mesure l'**orientation de la tête** (yaw/pitch estimés à partir des 5 points clés du visage, `estimer_pose`) et l'API la **vérifie** à chaque étape (`PoseVisage.cs`, seuils larges) : sinon elle renvoie la consigne à corriger (« Tourne un peu plus la tête vers ta gauche »). Elle refuse aussi une photo qui ne ressemble pas aux précédentes (similarité < 0,25 : une seule personne par compte) ; refaire une étape remplace sa photo ; après 2 échecs on peut passer une étape (sauf « de face »). Migration `AddPoseVisage` (pose, yaw, pitch). Testé : 17 tests Python, API (pose refusée / acceptée, autre personne refusée, remplacement) et interface (compte à rebours, succès, erreurs, passer, bilan). Ce même calcul d'orientation servira de **défi actif anti-fraude** à la connexion (niveau 2). **Reste (niveaux 2 et 3)** : anti-fraude (défi actif + modèle anti-usurpation), limite d'essais et journal des connexions, rapport d'évaluation (ROC, FAR/FRR, comparaison de modèles, attaques ISO 30107-3), Docker, analyse d'impact RGPD.
- [ ] Système de notification email/SMS au client et au chauffeur lors de l'affectation d'une course (infrastructure email prête — Brevo/MailKit déjà utilisés pour le mot de passe oublié — mais le déclenchement à l'affectation n'est pas codé ; SMS toujours pas commencé)
- [~] Étape 2 : moteur d'optimisation OR-Tools — **démarré le 2026-08-27** (voir §Partie IA/ML pour le détail et l'état d'avancement)
- [ ] Étape 2 : modèles Machine Learning sur historique (au-delà de l'analyse de motifs récurrents, un vrai modèle prédictif reste à faire si souhaité)

## 7. Déploiement et tests de performance (2026-12)

### Déploiement

Les données réelles de l'application (clients, chauffeurs, visages) ne doivent pas quitter la
machine locale — l'hébergement cloud public (évalué : Render + Neon + Google Cloud Run) a donc
été écarté au profit d'un **déploiement Kubernetes local** (Docker Desktop), qui reste du
"vrai" déploiement (orchestration de conteneurs, Ingress, mise à jour continue) sans exposer les
données sur internet.

- Manifestes dans `k8s/` : `Deployment` + `Service` pour backend/frontend/ai-service,
  `Deployment` + `Service` + `PersistentVolumeClaim` pour PostgreSQL, `Ingress` (NGINX) avec TLS.
- Accessible sur **`https://epilobeai.local`** — certificat généré par `mkcert` (autorité locale
  installée dans le magasin de certificats Windows), donc reconnu sans avertissement par le
  navigateur. Un vrai certificat (pas auto-signé "nu") est nécessaire ici : les navigateurs
  n'autorisent l'accès à la caméra (Face ID) que sur HTTPS ou `localhost`.
- **Intégration continue de déploiement (CD)** : `.github/workflows/cd.yml`, déclenché uniquement
  sur `push` vers `main` (jamais sur `pull_request` — le dépôt étant public, un *self-hosted
  runner* qui réagirait aussi aux PR externes permettrait à n'importe qui de faire exécuter du
  code sur la machine). Le runner tourne sur la machine qui héberge le cluster (GitHub Actions ne
  peut pas atteindre un cluster local directement) : reconstruit les 3 images et redéploie
  automatiquement à chaque push.
- `docker compose up -d` reste disponible en parallèle comme méthode de lancement local plus
  simple (voir §5), indépendante du cluster Kubernetes.

### Tests de performance

Outil : [`autocannon`](https://github.com/mcollina/autocannon) (charge HTTP, percentiles de
latence, requêtes/seconde). Ne cible que des pages **en lecture seule** (page de connexion) pour
ne jamais polluer les vraies données avec du trafic de test.

```bash
npx --yes autocannon -c 20 -d 15 https://epilobeai.local/
```

| Environnement | Requêtes/sec (moyenne) | Latence médiane | Latence p97.5 | Erreurs |
|---|---|---|---|---|
| Local simple (`docker compose`, `http://localhost:5173`) | ~8 300 | 8 ms | 16 ms | 119 / 125 000 (0,1 %, transitoires) |
| Kubernetes + Ingress + HTTPS (`https://epilobeai.local`) | ~5 566 | 9 ms | 17 ms | 0 / 84 000 |

Le débit légèrement inférieur en Kubernetes s'explique par le passage supplémentaire par
l'Ingress (reverse proxy) et le chiffrement TLS — un compromis attendu entre l'architecture
"production-like" (sécurité, routage) et la vitesse brute d'un accès direct.
