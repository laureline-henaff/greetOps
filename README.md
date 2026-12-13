# greetOps

**greetOps** est une petite API de salutation en Node.js qui sert de terrain d'expérimentation pour une chaîne DevOps complète : intégration continue avec GitHub Actions, tests unitaires, d'intégration et de bout en bout avec Jest, rapports de tests Allure publiés sur GitHub Pages, métriques de tests exposées à Prometheus et image Docker.

## Fonctionnalités

- **Génération de salutations** : messages personnalisés générés par `src/greeting.js`.
- **Serveur d'API REST** : construit avec Express dans `src/server.js`, avec des routes GET et POST pour les salutations.
- **Tests** : suites de tests avec Jest :
  - tests unitaires dans `tests/unit/` (`greeting.test.js`, `server.test.js`) ;
  - tests d'intégration dans `tests/integration/app.test.js` ;
  - tests de bout en bout dans `tests/e2e/e2e.test.js`.
- **Rapports Allure** : les résultats des tests sont écrits dans `allure-results/` et peuvent être consultés en local ou sur GitHub Pages.
- **Exportateur Prometheus** : `src/allure-prometheus-exporter.js` convertit les résultats Allure en métriques Prometheus.
- **CI/CD** : workflows GitHub Actions pour le lint, les tests et la couverture (`ci.yml`) et pour la publication du rapport Allure (`pages.yml`).
- **Docker** : un `Dockerfile` qui installe les dépendances, lance les tests et démarre l'exportateur.
- **Lint** : configuré avec ESLint (via `eslint.config.js`).

## Prérequis

- Node.js (voir les versions ci-dessous). Avec nvm, lancez `nvm use`.
- npm (fourni avec Node.js).
- Facultatif : Docker, Prometheus.

<!-- readme-sync:start -->

| Tool | Version |
| --- | --- |
| Node.js (nvm et CI) | `v26.15.0` |
| Node.js (version minimale) | `>=26.15.0` |
| Express | `5.3.0` |
| Jest | `30.5.2` |
| ESLint | `10.16.0` |

<!-- readme-sync:end -->

## Installation

1. Forkez puis clonez le dépôt.
2. Installez les dépendances :

```
npm install
```

## Utilisation

Démarrez le serveur :

```
npm start
```

Le serveur écoute sur le port 3000 (ou `process.env.PORT`). Routes disponibles :

- `GET /hello` et `GET /hello/:name` : renvoient une salutation (par exemple « Hello world! » ou « Hello world! From [name] »).
- `POST /hello` : attend le nom dans l'en-tête `x-name`. Renvoie `400` si l'en-tête est absent.

## Tests

Lancez les tests avec Jest :

- Tous les tests : `npm test`
- Tests unitaires : `npm test -- tests/unit/`
- Tests d'intégration : `npm test -- tests/integration/`
- Tests de bout en bout : `npm test -- tests/e2e/`

`npm test` vide `allure-results/` avant chaque exécution. La suite `tests/unit/misc.test.js` (un test qui échoue volontairement, un test ignoré et un test lent) est exclue par défaut ; pour la lancer :

```
npm run test:trigger-alarm
```

## Rapports Allure

Après avoir lancé les tests, ouvrez le rapport en local :

```
npm run alluviewer
```

À chaque push, le workflow `pages.yml` génère le rapport ; il est déployé sur GitHub Pages uniquement depuis la branche `master`.

## Exportateur Prometheus

Pour le démarrer :

```
npm run exporter
```

Il est accessible sur `http://localhost:9091/metrics` (ou `process.env.PORT`) et expose :

- `allure_tests_total`
- `allure_tests_passed`
- `allure_tests_failed`
- `allure_tests_skipped`
- `allure_tests_avg_duration_milliseconds`

Une configuration de collecte Prometheus est fournie dans `prometheus.yml` (interroge `localhost:9091` toutes les 5 secondes).

## Docker

Construisez l'image (les tests sont exécutés pendant la construction) puis démarrez l'exportateur :

```
docker build -t greetops .
docker run -p 9091:9091 greetops
```

## Intégration continue

- `.github/workflows/ci.yml` : à chaque push et pull request sur `master`, installe les dépendances, lance le lint, les tests unitaires avec couverture et les tests d'intégration, puis envoie la couverture à Codecov.
- `.github/workflows/pages.yml` : à chaque push, lance les tests et génère le rapport Allure ; le déploiement sur GitHub Pages n'a lieu que depuis `master`.

## Mises à jour des dépendances

Le workflow **Migrations Node.js et dépendances** vérifie chaque jour Node.js, l’image Docker Alpine, les paquets npm et les actions GitHub. Les mises à jour npm mineures et correctives sont regroupées. Le bot peut aussi proposer une mise à jour majeure npm dans une PR dédiée.

Le bot aligne le tag et le digest de l’image, `.nvmrc` et `engines.node` dans les deux fichiers npm. Il utilise la CI existante pour construire l’image Docker, vérifier le lint et exécuter les tests Jest avant d’ouvrir une PR. Le lancement manuel est disponible dans GitHub Actions et la fusion reste manuelle.

Pour ouvrir une PR qui modifie les workflows, le bot utilise le secret `GREETOPS_WORKFLOWS_TOKEN`, avec des droits d’écriture sur les contenus, les pull requests et les workflows de greetOps. Sans ce secret, il joint les fichiers candidats à l’exécution.

## Structure du projet

- `src/greeting.js` : logique principale de salutation.
- `src/server.js` : configuration du serveur Express.
- `src/allure-prometheus-exporter.js` : exportateur Prometheus pour les résultats Allure.
- `tests/` : suites de tests (unitaires, intégration, bout en bout).
- `jest.config.js` : configuration de Jest (environnement Allure).
- `prometheus.yml` : configuration de collecte Prometheus.
- `Dockerfile` : définition de l'image Docker.
- `.github/workflows/` : workflows GitHub Actions.
- `eslint.config.js` : configuration d’ESLint et exclusions du lint.
- `.nvmrc` : version de Node.js.
- `package.json` : métadonnées du projet, dépendances et scripts.

## Dépendances

- **Exécution** : Express (serveur web), Axios (client HTTP), Supertest (utilitaire de test).
- **Développement** : ESLint (lint), Jest (tests), Allure (rapports de tests), prom-client (métriques Prometheus), del-cli et rimraf (nettoyage).

## Contribuer

1. Forkez le dépôt.
2. Créez une branche de fonctionnalité.
3. Lancez les tests et le lint.
4. Soumettez une pull request.
