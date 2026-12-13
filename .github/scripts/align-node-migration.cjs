const { execFileSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');

const nodeImage = /^(FROM[ \t]+node:)(\d+(?:\.\d+){0,2})(-alpine(?:\d+(?:\.\d+)*)?)(?:@sha256:[a-f0-9]{64})?(?=[ \t\r\n]|$)/mi;
const exactVersion = /^\d+\.\d+\.\d+$/;
const workflows = ['ci.yml', 'node-migrations.yml', 'pages.yml'];
const actionRef = /^([ \t]*(?:-[ \t]*)?uses:[ \t]+)([\w.-]+\/[\w.-]+)@v(\d+)(?=[ \t\r\n]|$)/gm;
const major = (version) => Number(version.split('.')[0]);
const compare = new Intl.Collator('en', { numeric: true }).compare;
const read = (path) => readFileSync(path, 'utf8');
const readJson = (path) => JSON.parse(read(path));
const writeJson = (path, object) => writeFileSync(path, JSON.stringify(object, null, 2) + '\n');
const output = (command, args) => execFileSync(command, args, { encoding: 'utf8', timeout: 60_000 }).trim();

function plannedVersions(releases, current) {
  const versions = releases
    .map(({ version, lts }) => ({ version: version.replace(/^v/, ''), lts }))
    .filter(({ version }) => exactVersion.test(version) && compare(version, current) >= 0);
  const nextLts = versions
    .filter(({ version, lts }) => typeof lts === 'string' && major(version) > major(current))
    .map(({ version }) => major(version))
    .sort((left, right) => left - right)[0];
  return versions
    .filter(({ version, lts }) => major(version) === major(current) ||
      (major(version) === nextLts && typeof lts === 'string'))
    .map(({ version }) => version)
    .sort((left, right) => compare(right, left));
}

function imageDigest(version, variant) {
  const tag = 'node:' + version + variant;
  let info;
  try {
    info = output('docker', ['buildx', 'imagetools', 'inspect', tag]);
  } catch (error) {
    if (/manifest unknown|\bnot found\b/i.test(String(error.stderr))) {
      return undefined;
    }
    throw error;
  }
  const digest = info.match(/^Digest:\s+(sha256:[a-f0-9]{64})$/m)?.[1];
  if (!digest) {
    throw new Error('Digest Docker introuvable pour ' + tag);
  }
  return digest;
}

async function alignRuntime() {
  const dockerfile = read('Dockerfile');
  const image = dockerfile.match(nodeImage);
  if (!image) {
    throw new Error('Image de base Node.js Alpine introuvable dans Dockerfile.');
  }

  const current = read('.nvmrc').trim().replace(/^v/, '');
  if (!exactVersion.test(current)) {
    throw new Error('Version exacte de Node.js attendue dans .nvmrc.');
  }
  const response = await fetch('https://nodejs.org/dist/index.json', {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error('Le registre Node.js a répondu HTTP ' + response.status);
  }

  for (const version of plannedVersions(await response.json(), current)) {
    const digest = imageDigest(version, image[3]);
    if (!digest) {
      continue;
    }
    console.log('Node.js ' + current + ' → ' + version + ' (' + digest + ')');
    writeFileSync('Dockerfile', dockerfile.replace(nodeImage, (_line, prefix, _old, suffix) => prefix + version + suffix + '@' + digest));
    writeFileSync('.nvmrc', 'v' + version + '\n');
    const minimum = '>=' + version;
    const manifest = readJson('package.json');
    if (manifest.engines?.node !== minimum) {
      manifest.engines = { ...manifest.engines, node: minimum };
      writeJson('package.json', manifest);
    }
    const lock = readJson('package-lock.json');
    const root = lock.packages[''];
    if (root.engines?.node !== minimum) {
      root.engines = { ...root.engines, node: minimum };
      writeJson('package-lock.json', lock);
    }
    return;
  }
  throw new Error('Aucune image Alpine publiée pour Node.js ' + current + ' ou une version compatible plus récente.');
}

function updateOneMajor() {
  const upgrades = JSON.parse(output('npm', [
    'exec', '--yes', '--package=npm-check-updates@19.6.1', '--',
    'ncu', '--jsonUpgraded', '--peer',
  ]));
  const manifest = readJson('package.json');
  const lock = readJson('package-lock.json');
  for (const name of Object.keys(upgrades).sort()) {
    const desired = upgrades[name].match(/^[~^]?(\d+)\.\d+\.\d+$/);
    const current = lock.packages['node_modules/' + name]?.version;
    if (!desired || !current || Number(desired[1]) <= major(current)) {
      continue;
    }
    const section = Object.hasOwn(manifest.dependencies ?? {}, name) ? 'dependencies' : 'devDependencies';
    if (!Object.hasOwn(manifest[section] ?? {}, name)) {
      continue;
    }
    manifest[section][name] = upgrades[name];
    writeJson('package.json', manifest);
    console.log(name + ' : ' + current + ' → ' + upgrades[name]);
    return;
  }
}

function updateActions(directory) {
  const releases = new Map();
  const updates = new Map();
  for (const file of workflows) {
    const previous = read('.github/workflows/' + file);
    const candidate = previous.replace(actionRef, (line, prefix, repo, current) => {
      if (!releases.has(repo)) {
        const tag = output('gh', ['api', 'repos/' + repo + '/releases/latest', '--jq', '.tag_name']);
        const stable = tag.match(/^v?(\d+)(?:\.\d+){0,2}$/);
        if (!stable) {
          throw new Error('Version stable inattendue pour ' + repo + ' : ' + tag);
        }
        releases.set(repo, Number(stable[1]));
      }
      const latest = releases.get(repo);
      if (latest <= Number(current)) {
        return line;
      }
      updates.set(repo + '@v' + current, '- ' + repo + ' : v' + current + ' → v' + latest);
      return prefix + repo + '@v' + latest;
    });
    if (candidate !== previous) {
      writeFileSync(directory + '/' + file, candidate);
    }
  }
  writeFileSync(directory + '/actions.md', updates.size ? [...updates.values()].join('\n') + '\n' : '');
}

if (require.main === module) {
  Promise.resolve().then(() => {
    switch (process.argv[2]) {
      case 'runtime': return alignRuntime();
      case 'npm-major': return updateOneMajor();
      case 'actions': return updateActions(process.argv[3]);
      default: throw new Error('Commande attendue : runtime, npm-major ou actions.');
    }
  }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { plannedVersions };
