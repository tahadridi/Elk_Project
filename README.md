# Security Monitoring — Laboratoire ELK

Pipeline de collecte, de normalisation et de visualisation de logs de sécurité
(CSV + JSON + TXT) basé sur la stack Elastic : **Elasticsearch, Logstash, Kibana**,
complété par une API Flask, MongoDB, Redis et une console web.

Le Sprint 3 (API, authentification, politiques de sécurité) et le Sprint 4
(interface web, GeoIP City, dashboard enrichi, tests d'intégration) sont
implémentés et vérifiés.

## Statut du projet

| Fonctionnalité | État |
| --- | --- |
| Stack ELK reproductible avec Docker Compose | Implémenté |
| Ingestion CSV + JSON + TXT | Implémenté |
| Normalisation ECS | Implémenté |
| Séparation des lignes invalides (`logs-parse-errors-*`) | Implémenté |
| Dashboard Kibana `Vue d'ensemble sécurité` (14 panneaux) | Implémenté |
| API Flask / JWT / rôles | Implémenté |
| MongoDB : utilisateurs, settings, uploads, historique, événements | Implémenté |
| Redis : rate limiting, cache, révocation JWT, file d'upload | Implémenté |
| Politique GeoIP | Implémenté |
| Console web responsive Bootstrap 5 / Chart.js / DataTables.js | Implémenté |
| Vue sécurité : carte Leaflet, donuts, top IP, timeline, alertes | Implémenté |
| Tests unitaires et test d'intégration upload → Elasticsearch | Implémenté |

## Architecture

```text
Console web / API  ──> Flask ──> MongoDB / Redis
        │                      └──> Elasticsearch
        └──> /data/input ──> csv-ingest / json-ingest / txt-ingest
                              └──> normalize ──> logs-security-YYYY.MM.dd
                                             └──> logs-parse-errors-YYYY.MM
```

- **Elasticsearch** : stockage, recherche, statistiques et état des uploads.
- **Logstash** : quatre pipelines (`csv-ingest`, `json-ingest`, `txt-ingest`,
  `normalize`) déclarés dans `infra/logstash/pipelines.yml`.
- **Kibana** : data views et dashboard `Vue d'ensemble sécurité` enrichi
  (KPI, timeline, répartitions, investigation, heatmap, auto-refresh 60 s),
  intégré par iframe dans la console.
- **MongoDB** : utilisateurs, paramètres, fichiers, historique et événements.
- **Redis** : rate limiting, cache de recherche, révocation JWT et file d'upload.


## Prérequis

- Docker 24+ et Docker Compose v2 (`docker compose`).
- Python 3.10+ (le générateur et le script de vérification utilisent la
  bibliothèque standard ; `Faker` est installé dans le venv local).
- `make`, `curl`.
- Environ 4 Go de RAM disponibles.

## Démarrage rapide

```bash
make setup
cp .env.example .env
# Éditer .env (mots de passe MongoDB / Redis)
make demo
```

`make demo` démarre la stack, attend les services, installe les templates,
importe le dashboard Kibana, génère les logs, attend l'ingestion puis lance la
vérification.

Démarrage manuel :

```bash
make up
make wait
make init
make kibana
make gen
make verify
```

## Commandes

| Commande | Description |
| --- | --- |
| `make setup` | Crée `.venv` et installe `scripts/requirements.txt`. |
| `make up` | Démarre la stack en arrière-plan. |
| `make wait` | Attend Elasticsearch, Logstash et Kibana. |
| `make init` | Installe les templates d'index Elasticsearch. |
| `make kibana` | Importe la data view et le dashboard depuis le NDJSON. |
| `make dashboard` | Reconstruit le dashboard Kibana et réexporte le NDJSON. |
| `make gen` | Génère les logs CSV + JSON dans `data/input/`. |
| `make verify` | Vérifie l'ingestion de bout en bout. |
| `make restart-logstash` | Recharge la configuration des pipelines. |
| `make logs` | Suit les logs des conteneurs. |
| `make ps` | Affiche l'état des conteneurs. |
| `make reset` | Arrête la stack, supprime les volumes et les logs générés. |
| `make demo` | Enchaîne `up`, `wait`, `init`, `kibana`, `gen`, puis `verify`. |
| `make api` | Rebuild et redémarre le service Flask. |
| `make api-logs` | Suit les logs du conteneur `webapp`. |
| `make seed` | Crée les comptes `admin`, `analyst` et `user`. |
| `make test` | Lance les tests unitaires dans `webapp`. |
| `make test-integration` | Lance le test live upload → Elasticsearch. |
| `python3 scripts/smoke_ui.py` | Teste l'UI dans Playwright et produit les captures. |

Variables utiles :

```bash
make gen GEN_ARGS="--count 5000 --days 7 --with-errors --seed 7"
make verify ES_URL=http://localhost:9200
```

## Accès

| Service | URL / port |
| --- | --- |
| Console web | <http://localhost:8000/> |
| Documentation API | <http://localhost:8000/api/v1/docs> |
| Health | <http://localhost:8000/health> |
| Kibana | <http://localhost:5601> |
| Elasticsearch | <http://localhost:9200> |
| API Logstash | <http://localhost:9600> |
| MongoDB | `127.0.0.1:27018` |
| Redis | `127.0.0.1:6379` |

## Résultat attendu

Après `make demo` avec les paramètres par défaut :

- **4 000** documents dans `logs-security-*` (2 000 CSV + 2 000 JSON).
- **5** documents dans `logs-parse-errors-*` (IP/date invalides et JSON
  corrompu).
- `event.dataset` contient `csv` et `json`.
- `log.level` contient `INFO`, `WARNING`, `ERROR` et `CRITICAL`.
- Les IP publiques sont enrichies par GeoIP.
- Kibana : **Dashboards → Vue d'ensemble sécurité**.
- `make verify` se termine par :
  `RESULT: OK - Sprint 2 ingestion verified`.

### Validation navigateur

Le smoke Playwright couvre login, dashboard, vue sécurité (carte + 4 graphiques
+ alertes), upload via l'UI, recherche, Détails, historique, Kibana, 404 et
absence d'erreurs JavaScript :

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
python scripts/smoke_ui.py
```

Si Chromium n'est pas utilisable, un Chrome existant peut être réutilisé :

```bash
SMOKE_CHROME_PATH="/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" \
  python3 scripts/smoke_ui.py
```

Les captures sont dans `docs/livrables/sprint-4/captures/` (dont
`security-overview-desktop.png`) et le rapport dans
`docs/livrables/sprint-4/sprint-4-rapport.md`.

## Structure du dépôt

```text
.
├── docker-compose.yaml
├── Makefile
├── .env.example
├── backend/
│   ├── app/static/vendor/  # Bootstrap, Chart.js, jQuery, DataTables
│   ├── app/static/ui/      # modules UI et pages
│   ├── app/templates/      # index.html et 404.html
│   └── tests/              # tests unitaires et intégration
├── data/input/          # logs générés (git-ignoré)
├── docs/livrables/sprint-4/
│   ├── sprint-4-rapport.md
│   └── captures/        # preuves desktop/tablette/mobile
├── infra/
│   ├── elasticsearch/   # templates + exemple de document
│   ├── kibana/exports/  # dashboard Vue d'ensemble sécurité
│   └── logstash/        # pipelines CSV, JSON, normalize
└── scripts/             # génération, init, dashboard, smoke UI, vérification
```

Le dossier `docs/` reste local, sauf le rapport Sprint 4 et ses captures qui
sont versionnés pour servir de preuves de démonstration.

## Dépannage

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| `make up` échoue sur `.env` | Fichier `.env` absent | `cp .env.example .env` puis éditer les mots de passe. |
| Aucun document après `make gen` | Pipeline en erreur ou sincedb obsolète | `make logs`, puis `make reset` pour rejouer depuis zéro. |
| `composable template ... would cause data streams ...` | Template `logs-parse-errors` absent | `make init` ou `make reset`. |
| `json-ingest in=0` | Fichier ignoré à cause du sincedb | `make reset` puis relancer la démo. |
| Dashboard absent dans Kibana | Import non exécuté | `make kibana`. |
| Port déjà utilisé | Service local sur le même port | Modifier la section `ports` de `docker-compose.yaml`. |
| Kibana lent au premier démarrage | Initialisation de Kibana | Attendre `make wait` ou consulter `make ps`. |

Commandes de diagnostic :

```bash
docker compose ps
docker compose logs --tail=100 logstash
make verify
```

## Sécurité

- Le fichier `.env` est **git-ignoré** et ne doit jamais être commité.
- La sécurité Elasticsearch (`xpack.security.enabled=false`) et l'absence de
  TLS sont adaptées à un laboratoire local uniquement, pas à la production.
- Les identifiants Jira ou tout autre secret ne doivent pas être stockés dans
  le dépôt. Le jeton Jira utilisé pendant le projet doit être révoqué/rotaté.
- Les logs générés sont synthétiques (Faker) et ne contiennent pas de données
  personnelles réelles.
- Les événements applicatifs (connexions, blocages, administration) sont aussi
  indexés dans Elasticsearch avec `event.dataset=app.live` : ils apparaissent
  dans la vue sécurité avec les journaux importés. Les IP privées ne sont pas
  géolocalisées et ne génèrent donc pas de point sur la carte.

## Documentation

- `docs/livrables/sprint-3/sprint-3-rapport.md` : rapport Sprint 3.
- `docs/livrables/sprint-4/sprint-4-rapport.md` : rapport Sprint 4 et captures.
- `backend/README.md` : documentation de l'API.
- `docs/architecture.md` et `docs/ingestion.md` : notes locales d'architecture.

Le README reste la référence pour démarrer et utiliser le projet.

## Suivi Jira

La mise à jour des tickets **SCRUM-79 à SCRUM-85** reste manuelle : passer les
tickets au statut Done après validation, en joignant les rapports et les preuves
d'exécution.
