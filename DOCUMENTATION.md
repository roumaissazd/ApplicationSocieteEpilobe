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
- **Authentification JWT + rôles** : table `db_utilisateur` (mot de passe hashé avec BCrypt), `POST /api/Auth/register` et `/login` (endpoints publics). **4 rôles** : `Admin`, `Planificateur` (accès complet), `Visiteur` (lecture seule), `EnAttente` (aucun accès, en attente d'approbation). Le tout premier compte créé sur le système devient automatiquement Admin ; tous les suivants naissent `EnAttente`. Tous les endpoints GET nécessitent `Admin,Planificateur,Visiteur` ; tous les POST/PUT/DELETE nécessitent `Admin,Planificateur` (le Visiteur ne peut jamais écrire, vérifié via 403). `UsersController` (`GET /api/Users`, `PUT /api/Users/{id}/role`, `DELETE /api/Users/{id}`) réservé à `Admin`, avec protection anti-auto-modification/suppression de son propre compte. Token valable 8h (`appsettings.json` → section `Jwt`) — **un changement de rôle ne s'applique qu'après reconnexion** (le token JWT porte le rôle au moment de l'émission, pas de revalidation live).

### Frontend (React + Vite)
- Application React (Vite) avec `react-router-dom` pour la navigation.
- **Design "produit SaaS"** (refonte complète) : palette indigo/slate professionnelle (`--primary: #4F46E5`, sidebar `#111827`, surfaces neutres), police **Inter** (Google Fonts), composants avec ombres douces à plusieurs niveaux (`--shadow-sm/md/lg`). Pas de dépendance jQuery/Bootstrap JS — composants React natifs.
- **Animations** : entrée en fondu des pages/cartes/stat-cards au chargement (`fadeInUp`, décalées en cascade sur le tableau de bord), boutons avec effet de survol (légère élévation + assombrissement), sidebar avec indicateur actif animé (barre latérale) et glissement au survol, navbar avec flou d'arrière-plan (`backdrop-filter`), champ de recherche avec halo au focus, spinner de chargement (`Loader.jsx`) à la place du texte statique.
- **Navbar** : lien Accueil, lien Contact (infos EPILOBE/tuteur), et une **barre de recherche contextuelle** (`SearchContext` + hook `usePageSearch(placeholder)`) — chaque page déclare son propre placeholder et filtre ses propres données selon la saisie ; la recherche se réinitialise au changement de page.
- Pages : **Tableau de bord** (stats + planification du jour + aperçu chauffeurs/clients), **Planning** (liste + gestion/affectation), **Courses** (table active `db_courses`, courses pas encore rattachées à une planification), **Chauffeurs** (affiche les dossiers RH `db_chauffeur_dossier`, 16 colonnes : identité, partenaire, coordonnées complètes, voiture, présence Visualimo, contrat, permis), **Clients** (vraie table `db_client`, import EPILOBE — voir §Backend), **Contacts** (`db_contact`), **Historique** (archive `db_courses_historique`, recherche server-side), **Contact** (page statique infos EPILOBE, distincte de la page Contacts).
- Tous les appels HTTP passent par `src/api.js`, qui centralise l'URL de l'API (`http://localhost:5190`) et attache automatiquement le token JWT (`Authorization: Bearer ...`) à chaque requête.
- **Authentification** : pages `/login` et `/register` (hors layout principal), `AuthContext` (token + utilisateur + rôle en `localStorage`), `ProtectedRoute` qui redirige vers `/login` si non connecté. Nom de l'utilisateur + bouton déconnexion dans la navbar. Une session expirée (401) déconnecte automatiquement.
- **Gestion des rôles** : page `/utilisateurs` (`UsersPage.jsx`), lien "Utilisateurs" dans la sidebar **visible uniquement pour l'Admin** (`isAdmin` dans `AuthContext`), route protégée en plus par `AdminRoute` (redirige un non-admin vers `/`). Écran dédié `PendingApprovalPage` affiché à la place du dashboard pour tout compte au rôle `EnAttente`. Le rôle `Visiteur` voit toutes les pages mais sans les actions d'écriture (masquées via `canWrite` dans `AuthContext` : boutons Valider/Affecter/Désaffecter cachés sur les pages Planning).
- **Réinitialisation de mot de passe (Admin)** : bouton « Réinitialiser le mot de passe » sur chaque compte de la page `/utilisateurs` → `PUT /api/Users/{id}/reset-password` (Admin uniquement), l'Admin saisit un **nouveau** mot de passe qui remplace le hash BCrypt existant. Il n'existe **aucun moyen de consulter le mot de passe d'origine d'un utilisateur** (BCrypt est un hachage à sens unique, y compris pour l'Admin) — c'est un choix de sécurité délibéré et non négociable, la réinitialisation est la seule alternative légitime.
- **Politique de mot de passe** : tout mot de passe (inscription, réinitialisation par l'Admin, ou changement par l'utilisateur lui-même) doit contenir au moins 7 caractères, une minuscule, une majuscule, un chiffre et un caractère spécial parmi `* @ - + =`. Règle centralisée côté backend dans `Services/PasswordPolicy.cs` (regex partagée, réutilisée par `AuthController.Register`, `UsersController.ResetPassword`, `AuthController.ReinitialiserMotDePasse` et `ProfilController.ChangerMotDePasse`) et dupliquée côté frontend dans `src/utils/passwordPolicy.js` pour la validation immédiate. Le mot de passe est toujours haché avec **BCrypt** avant stockage (jamais en clair) — c'est le "cryptage" déjà en place.
- **Mot de passe oublié (self-service par email)** : `POST /api/Auth/mot-de-passe-oublie` (email → génère un token aléatoire à usage unique valable 1h, stocké dans `db_utilisateur.reset_token`/`reset_token_expiration`, envoyé par email via `Services/EmailService.cs`) et `POST /api/Auth/reinitialiser-mot-de-passe` (token + nouveau mot de passe). Réponse volontairement identique que l'email existe ou non (anti-énumération de comptes). Pages `/mot-de-passe-oublie` et `/reinitialiser-mot-de-passe` (publiques, hors `ProtectedRoute`), lien "Mot de passe oublié ?" sur la page de connexion et sur la page profil (section mot de passe repliée par défaut derrière la phrase cliquable "Vous voulez modifier votre mot de passe ?"). **`EmailService` nécessite de vrais identifiants SMTP** (section `Smtp` dans `appsettings.Development.json` — Host/Port/User/Password/From, ex. Gmail + mot de passe d'application) pour envoyer un vrai email ; sans ça, il journalise le lien complet dans la console du backend au lieu d'échouer (mode dégradé pratique pour le développement local, mais **à configurer avec de vrais identifiants avant la soutenance/démo** si cette fonctionnalité doit être montrée en fonctionnement réel).
- **Profil personnel** (`ProfilController.cs`, route `/api/Profil`, `[Authorize]` sans restriction de rôle) : `GET` (ses propres infos), `PUT` (nom/email/adresse/téléphone), `PUT /mot-de-passe` (vérifie l'ancien mot de passe via BCrypt avant de le changer, contrairement à la réinitialisation Admin qui ne le demande pas), `POST /photo` (upload JPG/PNG/WEBP, 3 Mo max, stocké dans `wwwroot/uploads/avatars/` et servi via `app.UseStaticFiles()`). Colonnes `adresse`, `telephone`, `photo_url` ajoutées à `db_utilisateur` (migration `AddProfilFields`, toutes nullable). Côté frontend : cliquer sur le nom dans la navbar ouvre un **popover** (`ProfileMenu.jsx` — pas une page dédiée) avec photo/nom/email/rôle, et un bouton "Modifier mon profil" qui mène vers la vraie page d'édition `/profil/modifier` (`EditProfilePage.jsx`, design dédié dans `EditProfilePage.css`) : en-tête centré avec bannière dégradée + avatar superposé (bouton caméra pour changer la photo directement dessus), informations en grille 2 colonnes, section mot de passe façon "réglages" (icône + libellé + chevron) qui se déplie au clic.
- **Afficher/masquer le mot de passe** : composant réutilisable `components/PasswordInput.jsx` (bascule `type="password"`/`type="text"` + icône œil `IconEye`/`IconEyeOff`), utilisé sur les pages Connexion et Inscription.

### Partie IA/ML (étape 2 — non démarrée)
- Prévue en Python (Scikit-Learn / PyTorch / TensorFlow selon les besoins).
- Objectif : exploiter les 10 ans d'historique de courses pour améliorer la planification (prédiction de durée de trajet, détection de préférences, estimation de la demande...).
- S'intégrera avec le solveur OR-Tools (étape 2 également) côté backend .NET.

## 4. Prérequis techniques

- .NET SDK 8.0 (LTS)
- Node.js + npm
- PostgreSQL (local), base `epilobe` (déjà créée pour EpitTrack, réutilisée ici)
- (Étape 2) Python 3.x

## 5. Lancer le projet en local

**Backend** :
```bash
cd backend/EpilobeAI.Api
dotnet run --launch-profile http
```
Swagger disponible sur `http://localhost:5190/swagger`.

**Frontend** :
```bash
cd frontend
npm run dev
```
Application disponible sur `http://localhost:5173`.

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
- [x] **Gestion des rôles (Admin/Planificateur/Visiteur/EnAttente)** : premier compte = Admin auto, les suivants restent `EnAttente` jusqu'à attribution manuelle par un Admin (page `/utilisateurs`, visible seulement pour lui). `Visiteur` = lecture seule (actions d'écriture masquées côté UI + bloquées en 403 côté API), `Planificateur` = accès complet sauf gestion des comptes. Protection anti-auto-modification/suppression de son propre compte Admin. Testé de bout en bout : inscription → EnAttente → écran d'attente dédié → Admin attribue le rôle → reconnexion → accès conforme au rôle (lecture OK/écriture bloquée en 403 pour Visiteur, vérifié via API et UI), lien Admin et route `/utilisateurs` bien inaccessibles pour les autres rôles.
- [x] **Réinitialisation de mot de passe par l'Admin** : `PUT /api/Users/{id}/reset-password` + bouton dédié sur `/utilisateurs`. Testé de bout en bout via API : réinitialisation du mot de passe d'un compte `Visiteur`, connexion avec l'ancien mot de passe refusée (401), connexion avec le nouveau acceptée.
- [x] **Politique de complexité du mot de passe** (7 car. min., 1 minuscule, 1 majuscule, 1 chiffre, 1 caractère spécial `* @ - + =`) appliquée à l'inscription et à la réinitialisation admin, validée côté backend (`PasswordPolicy.cs`) et côté frontend (validation immédiate + message d'erreur). Testé via API : mot de passe faible rejeté (400) sur les deux endpoints, mot de passe conforme accepté.
- [x] **Profil personnel** : popover au clic sur le nom (navbar) + page dédiée `/profil/modifier` pour changer nom/email/adresse/téléphone/photo/mot de passe (avec vérification de l'ancien mot de passe, contrairement à la réinitialisation Admin). `ProfilController.cs`, colonnes `adresse`/`telephone`/`photo_url` ajoutées à `db_utilisateur`. Testé de bout en bout via API et navigateur : modification des infos persistée après rechargement, changement de mot de passe (ancien refusé ensuite, nouveau accepté), upload de photo (fichier stocké et servi correctement, affiché dans la navbar).
- [x] **Mot de passe oublié par email** : `POST /api/Auth/mot-de-passe-oublie` + `POST /api/Auth/reinitialiser-mot-de-passe`, pages publiques `/mot-de-passe-oublie` et `/reinitialiser-mot-de-passe`, liens sur la page de connexion et sur la page profil. Testé de bout en bout via API et navigateur : token généré et journalisé (mode dégradé sans SMTP configuré), réinitialisation avec le token fonctionne, ancien mot de passe accepté ensuite en connexion, token rejeté à la deuxième utilisation (usage unique).
- [x] **Redirection systématique vers le Tableau de bord après connexion** : avant, si une session expirait sur une page précise, la reconnexion y ramenait directement (`location.state.from`) ; maintenant `LoginPage.jsx` redirige toujours vers `/`, quelle que soit la page qui a déclenché la demande de connexion. Testé : accès direct à `/notes` sans être connecté → redirigé vers `/login` → connexion → atterrit bien sur `/` (Tableau de bord).
- [x] **Badge de notifications non lues sur "Notes internes"** : compteur synchronisé côté serveur (colonne `notes_dernier_vu` sur `db_utilisateur`), pas juste local au navigateur — reste cohérent si tu changes d'appareil. `GET /api/Notes/compteur` (nombre de messages créés après ta dernière visite, en excluant tes propres messages) et `POST /api/Notes/vu` (marque "maintenant" comme dernière visite). Frontend : `NotesUnreadContext.jsx` sonde le compteur toutes les 8s pour tout utilisateur `canWrite`, badge rouge affiché sur le lien sidebar (`9+` au-delà de 9), remis à zéro instantanément à l'ouverture de `/notes`. Testé de bout en bout : un Planificateur poste un message → le badge apparaît côté Admin → disparaît en ouvrant la page.
- [x] **Modification de message dans les Notes internes** : bouton crayon à côté de la corbeille (survol de la bulle), édition inline (Entrée pour valider, Échap pour annuler). `PUT /api/Notes/{id}` — **réservé à l'auteur du message uniquement**, contrairement à la suppression qui reste ouverte à l'Admin (modérer le contenu de quelqu'un d'autre serait trompeur, alors que le retirer ne l'est pas). Un message modifié affiche un indicateur "· modifié" à côté de l'heure (colonne `date_modification`), comme dans une vraie messagerie. Testé de bout en bout via API et interface : modification réussie, badge "modifié" affiché correctement.
- [x] **Pièces jointes dans les Notes internes** : bouton trombone dans le chat pour envoyer un fichier (PDF, Word, Excel, PowerPoint, CSV, TXT — 15 Mo max), avec ou sans message texte associé. `POST /api/Notes/fichier` (multipart, `IFormFile` + `contenu` optionnel), stockage dans `wwwroot/uploads/notes/` (nom généré en GUID, comme la photo de profil), colonnes `fichier_url`/`fichier_nom`/`fichier_taille` ajoutées à `db_note`. La suppression d'un message avec pièce jointe efface aussi le fichier physique sur le disque. Testé de bout en bout : upload via API et via l'interface (bouton trombone), fichier téléchargeable, suppression confirmée (fichier physique bien effacé du dossier).
- [x] **Notes internes (chat Admin/Planificateur)** : page dédiée `/notes` (lien "Notes internes" dans la sidebar, visible uniquement pour `Admin`/`Planificateur` via `canWrite`), route protégée en plus par `CanWriteRoute` (redirige un `Visiteur` vers `/` même en accès direct par URL). Table `db_note` (auteur, nom/email de l'auteur dupliqués sur le message pour rester lisible même si le compte est supprimé plus tard, contenu, date). `NotesController.cs` (`[Authorize(Roles = "Admin,Planificateur")]`) : `GET /api/Notes` (200 derniers messages), `POST /api/Notes`, `DELETE /api/Notes/{id}` (auteur du message ou Admin uniquement). Frontend `NotesPanel.jsx` (réutilisé dans `NotesPage.jsx`) : liste façon bulles de chat (messages "Toi" alignés à droite), rafraîchissement automatique toutes les 5s, Entrée pour envoyer (Maj+Entrée pour une nouvelle ligne), suppression au survol. Initialement affiché en widget sur le Tableau de bord, déplacé vers sa propre page suite à la demande d'un accès dédié via la sidebar. Testé de bout en bout : envoi/suppression en direct dans le navigateur, `403 Forbidden` confirmé pour un compte `Visiteur` essayant d'appeler `GET /api/Notes`.
- [ ] Import de courses réelles (seules les tables clients, contacts et dossiers chauffeurs contiennent des données réelles pour l'instant ; `db_chauffeur`/`db_courses` opérationnelles restent vides)
- [ ] Système de notification email/SMS au client et au chauffeur lors de l'affectation d'une course (discuté, pas commencé — mode démo/log proposé en attendant les comptes Brevo/Twilio)
- [ ] Étape 2 : moteur d'optimisation OR-Tools
- [ ] Étape 2 : modèles Machine Learning sur historique
