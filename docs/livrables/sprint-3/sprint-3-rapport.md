# Sprint 3 — Backend API et authentification

## Introduction

Ce troisième sprint a consisté à consolider la plateforme de supervision des logs de sécurité en mettant en place une API backend complète, sécurisée et conteneurisée. Les travaux ont porté sur l’authentification JWT, la gestion des rôles, le contrôle d’accès par politique GeoIP, l’ingestion et la validation des fichiers, ainsi que la recherche, l’export et les statistiques des logs. L’ensemble a été intégré à MongoDB, Redis, Elasticsearch et Logstash, avec documentation OpenAPI et tests automatisés, afin de fournir une base fiable pour les interfaces du sprint suivant.

> Ce sprint concerne le backend. L’interface HTML/CSS/JS a été ajoutée dans le sprint 4.

## Objectif principal

Fournir une API REST fonctionnelle et sécurisée capable de :

- authentifier les utilisateurs avec JWT ;
- gérer les rôles `admin`, `analyst` et `user` ;
- contrôler les connexions selon l’adresse IP et le pays ;
- recevoir et valider des fichiers de logs CSV, JSON et TXT ;
- rechercher, consulter et exporter les logs ingérés ;
- afficher des statistiques et administrer la plateforme.

## Technologies utilisées

- **Flask** : framework HTTP principal.
- **Flask-JWT-Extended** : génération, vérification et révocation des tokens JWT.
- **MongoDB** : utilisateurs, paramètres, fichiers uploadés, historique et événements de sécurité.
- **Redis** : rate limiting, blocage IP, cache de recherche, révocation JWT et file d’attente des uploads.
- **Elasticsearch** : stockage et recherche des logs normalisés.
- **Logstash** : ingestion et normalisation des fichiers CSV, JSON et TXT.
- **GeoIP2 / MaxMind** : détermination du pays à partir de l’adresse IP.
- **Faker** : génération de jeux de données de test réalistes.
- **Gunicorn** : serveur WSGI de production.
- **Docker Compose** : orchestration de tous les services.
- **Pytest** : tests unitaires et test d’intégration.

## Architecture simplifiée

```text
Client / API caller
        |
        v
Gunicorn -> wsgi.py -> create_app()
        |
        v
Blueprints API
(auth, admin, files, logs, stats, health, docs)
        |
        v
Services métier
(auth, policy, file, search, mongo, redis, geoip)
        |
        v
Stockage / infrastructure
MongoDB | Redis | Elasticsearch | Logstash | GeoIP
```

## Répartition des fichiers importants

### 1. Démarrage et configuration

| Fichier | Rôle |
|---|---|
| `backend/wsgi.py` | Point d’entrée WSGI utilisé par Gunicorn. |
| `backend/app/__init__.py` | Fabrique de l’application : configuration, extensions, JWT, blueprints, gestion d’erreurs et en-têtes de sécurité. |
| `backend/app/config.py` | Variables d’environnement : JWT, Mongo, Redis, Elasticsearch, upload, GeoIP, cache, etc. |
| `backend/app/extensions.py` | Crée et partage les clients JWT, Mongo, Redis et Elasticsearch. |
| `backend/seed.py` | Crée les paramètres par défaut et les comptes `admin`, `analyst`, `user`. |

### 2. Routes API

| Fichier | Rôle |
|---|---|
| `backend/app/api/auth.py` | Connexion, déconnexion avec révocation JWT et informations utilisateur. |
| `backend/app/api/admin.py` | Gestion des utilisateurs, paramètres, pays, événements de sécurité et IP bloquées. |
| `backend/app/api/files.py` | Aperçu, upload, liste filtrée/triée et état d’ingestion des fichiers. |
| `backend/app/api/logs.py` | Recherche, détail d’un log, export et historique des recherches. |
| `backend/app/api/stats.py` | Statistiques globales : total logs, erreurs, uploads, etc. |
| `backend/app/api/health.py` | Vérification de l’état de Mongo, Redis, Elasticsearch et Logstash. |
| `backend/app/api/docs.py` | Swagger UI et fichier OpenAPI. |

### 3. Services métier

| Fichier | Rôle |
|---|---|
| `backend/app/services/auth_service.py` | Vérifie les identifiants, hache les mots de passe et gère les utilisateurs. |
| `backend/app/services/policy_service.py` | Applique les règles de sécurité : pays autorisés/bloqués, paramètres d’upload et de recherche. |
| `backend/app/services/redis_client.py` | Rate limiting, IP blocks, cache recherche, révocation JWT et file d’attente des uploads. |
| `backend/app/services/geoip_service.py` | Récupère le pays associé à une adresse IP. |
| `backend/app/services/file_service.py` | Valide les fichiers, les enregistre, les met en file et suit leur ingestion. |
| `backend/app/services/search_service.py` | Construit les requêtes Elasticsearch, met en cache les résultats et gère recherche, export et statistiques. |
| `backend/app/services/mongo.py` | Crée les index, initialise les paramètres et enregistre les événements de sécurité. |

### 4. Utilitaires

| Fichier | Rôle |
|---|---|
| `backend/app/utils/security.py` | Décorateur `roles_required()` pour vérifier les rôles. |
| `backend/app/utils/validators.py` | Validation des fichiers CSV/JSON/TXT et extraction de l’IP client. |
| `backend/app/utils/responses.py` | Réponses JSON uniformes et pagination. |

### 5. Documentation, tests et infrastructure

| Fichier / dossier | Rôle |
|---|---|
| `backend/app/static/openapi.yaml` | Documentation OpenAPI de tous les endpoints. |
| `backend/README.md` | Guide d’utilisation du backend. |
| `backend/tests/` | Tests unitaires et test d’intégration. |
| `infra/logstash/pipeline/csv.conf` | Pipeline d’ingestion des fichiers CSV. |
| `infra/logstash/pipeline/json.conf` | Pipeline d’ingestion des fichiers JSON / NDJSON. |
| `infra/logstash/pipeline/txt.conf` | Pipeline d’ingestion des fichiers TXT. |
| `infra/logstash/pipeline/normalize.conf` | Normalisation commune et écriture dans Elasticsearch. |
| `infra/logstash/pipelines.yml` | Déclare les pipelines `csv-ingest`, `json-ingest`, `txt-ingest` et `normalize`. |
| `infra/elasticsearch/logs-security-template.json` | Mapping des logs valides : `date`, `keyword`, `ip`, `text`. |
| `infra/elasticsearch/logs-parse-errors-template.json` | Mapping des erreurs d’analyse. |
| `scripts/init_elasticsearch.sh` | Installe les templates Elasticsearch au démarrage. |
| `scripts/generate_logs.py` | Génère des logs de test avec Faker. |
| `scripts/download_geolite2.sh` | Télécharge la base MaxMind si une clé de licence est fournie. |
| `backend/Dockerfile` | Image Docker du service Flask/Gunicorn. |
| `docker-compose.yaml` | Démarre tous les services avec healthchecks, `depends_on` et réseaux bridge. |
| `Makefile` | Commandes simplifiées : `make up`, `make seed`, `make gen`, `make test`, `make test-integration`. |

## Pipelines Logstash

Quatre pipelines sont déclarés dans `infra/logstash/pipelines.yml` :

| Pipeline | Fichier | Rôle |
|---|---|---|
| `csv-ingest` | `infra/logstash/pipeline/csv.conf` | Lit `/data/input/*.csv`, valide les colonnes et envoie les événements à `normalize`. |
| `json-ingest` | `infra/logstash/pipeline/json.conf` | Lit `/data/input/*.json`, parse le JSON/NDJSON et envoie les événements à `normalize`. |
| `txt-ingest` | `infra/logstash/pipeline/txt.conf` | Lit `/data/input/*.txt`, extrait le `file_id` et envoie les événements à `normalize`. |
| `normalize` | `infra/logstash/pipeline/normalize.conf` | Parse les dates, mappe les champs ECS, enrichit avec GeoIP et écrit dans Elasticsearch. |

Les fichiers valides vont dans `logs-security-*`, les fichiers invalides dans `logs-parse-errors-*`.

## Template et mapping Elasticsearch

Le fichier `infra/elasticsearch/logs-security-template.json` définit le mapping principal :

| Champ | Type | Utilité |
|---|---|---|
| `@timestamp` | `date` | Tri et filtres temporels. |
| `message` | `text` | Recherche plein texte. |
| `log.level`, `service.name`, `event.action` | `keyword` | Filtres exacts et agrégations. |
| `source.ip` | `ip` | Requêtes IP et géolocalisation. |
| `file_id`, `tags`, `user.name` | `keyword` | Suivi d’ingestion et agrégations. |

Le script `scripts/init_elasticsearch.sh` installe les templates au démarrage via l’API `_index_template`.

## Principaux endpoints

| Méthode | Endpoint | Accès | Description |
|---|---|---|---|
| `GET` | `/health` | Public | État des dépendances. |
| `POST` | `/api/v1/auth/login` | Public | Connexion et génération du JWT. |
| `POST` | `/api/v1/auth/logout` | Authentifié | Déconnexion avec révocation du token. |
| `GET` | `/api/v1/auth/me` | Authentifié | Informations de l’utilisateur connecté. |
| `GET/POST` | `/api/v1/admin/users` | Admin | Liste / création d’utilisateurs. |
| `GET/PUT` | `/api/v1/admin/settings` | Admin | Lecture / modification des paramètres. |
| `GET` | `/api/v1/admin/security-events` | Admin | Journal des événements de sécurité. |
| `GET/POST/DELETE` | `/api/v1/admin/ip-blocks` | Admin | Gestion des IP bloquées. |
| `POST` | `/api/v1/files/preview` | Admin/Analyst | Aperçu des 10 premières lignes. |
| `POST` | `/api/v1/files/upload` | Admin/Analyst | Upload d’un fichier de logs. |
| `GET` | `/api/v1/files` | Authentifié | Liste avec filtres `status`, `format`, `date_from`, `date_to` et tri `sort`, `order`. |
| `GET` | `/api/v1/files/<file_id>` | Authentifié | Détail et état d’ingestion ; `?refresh=true` interroge Elasticsearch. |
| `GET` | `/api/v1/logs` | Authentifié | Recherche des logs avec filtres. |
| `GET` | `/api/v1/logs/<log_id>` | Authentifié | Détail d’un log à partir de son identifiant Elasticsearch. |
| `GET` | `/api/v1/logs/export` | Authentifié | Export CSV des logs. |
| `GET/DELETE` | `/api/v1/search/history` | Authentifié | Historique des recherches. |
| `GET` | `/api/v1/stats` | Authentifié | Statistiques globales. |
| `GET` | `/api/v1/docs` | Public | Documentation Swagger. |

## Fonctionnement des flux principaux

### 1. Connexion

1. L’utilisateur envoie son `username` et son `password`.
2. L’API récupère l’adresse IP du client.
3. Redis vérifie si cette IP est temporairement bloquée.
4. Le service GeoIP détermine le pays.
5. La politique de sécurité décide si le pays est autorisé.
6. Le mot de passe est vérifié avec bcrypt contre MongoDB.
7. Un token JWT contenant `username`, `role` et `jti` est généré.
8. Lors du logout, le `jti` est ajouté à une liste de révocation Redis : le token n’est plus accepté.

### 2. Upload et ingestion

1. L’utilisateur envoie un fichier CSV, JSON ou TXT.
2. `/files/preview` renvoie un aperçu des **10 premières lignes** sans enregistrer le fichier.
3. `/files/upload` valide le fichier, l’enregistre dans `/data/input`, crée une entrée Mongo `queued` et empile le `file_id` dans la file Redis `uploads:queue`.
4. Le pipeline Logstash correspondant lit le fichier et l’envoie à `normalize`.
5. Les logs sont écrits dans Elasticsearch avec le `file_id`.
6. `GET /files/<id>?refresh=true` compte les documents Elasticsearch, met le statut à `completed` et retire le `file_id` de la file d’attente.

### 3. Recherche et cache Redis

1. Les filtres de recherche sont envoyés à `/logs`.
2. Une clé de cache est calculée à partir des paramètres de recherche.
3. Si un résultat existe dans Redis, il est renvoyé immédiatement.
4. Sinon, Elasticsearch est interrogé et le résultat est mis en cache avec un TTL court.
5. Le cache est invalidé lorsqu’un upload passe au statut `completed`.

### 4. Administration

L’administrateur peut créer, modifier et désactiver des utilisateurs, modifier les paramètres, consulter les événements de sécurité et bloquer ou débloquer des adresses IP. Chaque action sensible est enregistrée dans MongoDB.

## Génération de données de test

Le livrable obligatoire est `scripts/generate_logs.py`, distinct de `seed.py` :

- `seed.py` crée seulement les comptes et paramètres ;
- `generate_logs.py` utilise **Faker** pour produire des fichiers CSV et NDJSON avec utilisateurs, IP, services, niveaux et horodatages réalistes ;
- l’option `--with-errors` ajoute des lignes invalides pour tester le pipeline `logs-parse-errors-*`.

Commande : `make gen`.

## Docker Compose

Le fichier `docker-compose.yaml` contient :

- des **healthchecks** pour Elasticsearch, Kibana, Logstash, MongoDB, Redis et `webapp` ;
- des **depends_on avec conditions de santé** pour Kibana, Logstash et `webapp` ;
- deux réseaux bridge explicites : `frontend` et `backend` ;
- des volumes partagés pour `/data/input`, les données Mongo, Redis et Elasticsearch.

## Tests

- Tests unitaires : `backend/tests/test_auth.py`, `test_admin.py`, `test_files.py`, `test_search.py`, `test_health.py`, `test_validators.py`.
- Test d’intégration : `backend/tests/test_upload_es_status.py` vérifie le flux complet **upload → Logstash → Elasticsearch → statut `completed`**.
- Le test d’intégration est marqué `@pytest.mark.integration` et s’exécute dans le conteneur `webapp` pour résoudre les noms de services Docker.

## Lancement rapide

```bash
cp .env.example .env
make up
make seed
make gen
make test
make test-integration
```

Accès utiles :

- Health : `http://localhost:8000/health`
- Documentation API : `http://localhost:8000/api/v1/docs`
- Kibana : `http://localhost:5601`

Comptes créés par le seed :

| Utilisateur | Rôle | Mot de passe par défaut |
|---|---|---|
| `admin` | `admin` | `ChangeMe-Admin-123!` |
| `analyst` | `analyst` | `ChangeMe-Analyst-123!` |
| `user` | `user` | `ChangeMe-User-123!` |

## Résultat

Le Sprint 3 livre une API backend opérationnelle, sécurisée et documentée. Elle couvre l’authentification, l’autorisation, la politique GeoIP, les trois pipelines d’ingestion, le mapping Elasticsearch, le cache et la file Redis, la recherche, l’export, les statistiques, l’administration et les tests. Elle sert de socle technique au Sprint 4, qui ajoute l’interface web et améliore le tableau de bord Kibana.
