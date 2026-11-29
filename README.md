# greetOps

**greetOps** is a small Node.js greeting API used as a playground for a full DevOps toolchain: CI with GitHub Actions, unit/integration/end-to-end tests with Jest, Allure test reports published to GitHub Pages, test metrics exposed to Prometheus, and a Docker image.

## Features

- **Greeting Functionality**: Generates personalized greetings via `src/greeting.js`.
- **REST API Server**: Built with Express in `src/server.js`, supporting GET and POST endpoints for greetings.
- **Testing**: Test suites with Jest:
  - Unit tests in `tests/unit/` (`greeting.test.js`, `server.test.js`).
  - Integration tests in `tests/integration/app.test.js`.
  - End-to-end tests in `tests/e2e/e2e.test.js`.
- **Allure Reports**: Test results are written to `allure-results/` and can be browsed locally or on GitHub Pages.
- **Prometheus Exporter**: `src/allure-prometheus-exporter.js` turns Allure results into Prometheus metrics.
- **CI/CD**: GitHub Actions workflows for lint, tests and coverage (`ci.yml`) and for publishing the Allure report (`pages.yml`).
- **Docker**: A `Dockerfile` that installs dependencies, runs the tests and starts the exporter.
- **Linting**: Configured with ESLint (via `.eslintrc.js` and `.eslintignore`).
- **Node.js Version Management**: Uses `.nvmrc` to specify Node.js v22.19.0.

## Prerequisites

- Node.js ≥22.19.0 (use `.nvmrc` with nvm: `nvm use`).
- npm (included with Node.js).
- Optional: Docker, Prometheus.

## Installation

1. Fork and clone the repository.
2. Install dependencies:

```
npm install
```

## Usage

Start the server:

```
npm start
```

The server runs on port 3000 (or `process.env.PORT`). Endpoints:

- `GET /hello/:name?`: Returns a greeting (e.g., "Hello world!" or "Hello world! From [name]").
- `POST /hello`: Expects `x-name` header for the name. Returns `400` if the header is missing.

## Testing

Run tests with Jest:

- All tests: `npm test`
- Unit tests: `npm test -- tests/unit/`
- Integration tests: `npm test -- tests/integration/`
- E2E tests: `npm test -- tests/e2e/`

`npm test` clears `allure-results/` before each run. The `tests/unit/misc.test.js` suite (an intentionally failing, a skipped and a slow test) is excluded by default; run it with:

```
npm run test:trigger-alarm
```

## Allure Reports

After running the tests, open the report locally:

```
npm run alluviewer
```

On every push, the `pages.yml` workflow generates the report and deploys it to GitHub Pages.

## Prometheus Exporter

To start it:

```
npm run exporter
```

It will run at `http://localhost:9091/metrics` (or `process.env.PORT`) and exposes:

- `allure_tests_total`
- `allure_tests_passed`
- `allure_tests_failed`
- `allure_tests_skipped`
- `allure_tests_avg_duration_milliseconds`

A Prometheus scrape configuration is provided in `prometheus.yml` (scrapes `localhost:9091` every 5 seconds).

## Docker

Build the image (tests are run during the build) and start the exporter:

```
docker build -t greetops .
docker run -p 9091:9091 greetops
```

## Continuous Integration

- `.github/workflows/ci.yml`: on push and pull request to `master`, installs dependencies, runs lint, unit tests with coverage, integration tests, and uploads coverage to Codecov.
- `.github/workflows/pages.yml`: on push, runs the tests, generates the Allure report and deploys it to GitHub Pages.

## Project Structure

- `src/greeting.js`: Core greeting logic.
- `src/server.js`: Express server setup.
- `src/allure-prometheus-exporter.js`: Prometheus exporter for Allure results.
- `tests/`: Test suites (unit, integration, e2e).
- `jest.config.js`: Jest configuration (Allure environment).
- `prometheus.yml`: Prometheus scrape configuration.
- `Dockerfile`: Docker image definition.
- `.github/workflows/`: GitHub Actions workflows.
- `.eslintrc.js`: ESLint configuration.
- `.eslintignore`: Files/directories excluded from linting.
- `.nvmrc`: Node.js version specification.
- `package.json`: Project metadata, dependencies, and scripts.

## Dependencies

- **Runtime**: Express (web server), Axios (HTTP client), Supertest (testing utility).
- **Dev**: ESLint (linting), Jest (testing), Allure (test reports), prom-client (Prometheus metrics), del-cli and rimraf (cleanup).

## Contributing

1. Fork the repo.
2. Create a feature branch.
3. Run tests and linting.
4. Submit a pull request.
