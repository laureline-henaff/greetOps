const statusContext = 'Node.js migration / CI';

function nodeSelector(dockerfile) {
  return dockerfile.match(
    /^FROM[ \t]+node:(\d+(?:\.\d+){0,2})-alpine(?:\d+(?:\.\d+)*)?(?:@sha256:[a-f0-9]{64})?(?=[ \t\r\n]|$)/mi
  )?.[1];
}

async function resolveVersion(selector) {
  const response = await fetch('https://nodejs.org/dist/index.json', {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Node.js release index returned HTTP ${response.status}`);
  }
  const releases = await response.json();
  const version = releases.map(({ version }) => version.slice(1)).find((candidate) =>
    /^\d+\.\d+\.\d+$/.test(candidate) &&
    (candidate === selector || candidate.startsWith(`${selector}.`))
  );
  if (!version) {
    throw new Error(`No stable Node.js release matches Docker tag ${selector}`);
  }
  return version;
}

module.exports = async ({ github, context, core }) => {
  const repo = context.repo;
  const repositoryNameWithOwner = `${repo.owner}/${repo.repo}`;
  const base = context.ref.replace(/^refs\/heads\//, '');
  const pullRequests = await github.paginate(github.rest.pulls.list, {
    ...repo,
    base,
    state: 'open',
  });
  const pr = pullRequests.find(({ user, head }) =>
    user.login === 'dependabot[bot]' &&
    head.repo?.full_name === repositoryNameWithOwner &&
    head.ref.startsWith('dependabot/docker/')
  );
  if (!pr) {
    core.info('No open Dependabot Docker pull request.');
    return;
  }

  async function readFile(path, ref = pr.head.sha) {
    const { data } = await github.rest.repos.getContent({ ...repo, path, ref });
    if (data.type !== 'file' || data.encoding !== 'base64') {
      throw new Error(`Could not read ${path} at ${ref}`);
    }
    return Buffer.from(data.content, 'base64').toString('utf8');
  }

  const [baseDockerfile, dockerfile] = await Promise.all([
    readFile('Dockerfile', pr.base.sha),
    readFile('Dockerfile'),
  ]);
  const selector = nodeSelector(dockerfile);
  if (!selector || selector === nodeSelector(baseDockerfile)) {
    core.info(`Pull request #${pr.number} leaves the Node.js version selector unchanged.`);
    return;
  }

  const [version, nvmrc, manifestText, lockText] = await Promise.all([
    resolveVersion(selector),
    readFile('.nvmrc'),
    readFile('package.json'),
    readFile('package-lock.json'),
  ]);
  const manifest = JSON.parse(manifestText);
  const lock = JSON.parse(lockText);
  const minimum = `>=${version}`;

  const stringify = (value) => `${JSON.stringify(value, null, 2)}\n`;
  const updates = [
    { path: '.nvmrc', before: nvmrc, after: `v${version}\n` },
    {
      path: 'package.json',
      before: manifestText,
      after: manifest.engines?.node === minimum ? manifestText : stringify({
        ...manifest,
        engines: { ...manifest.engines, node: minimum },
      }),
    },
  ];
  const rootPackage = lock.packages[''];
  if (rootPackage.engines?.node !== minimum) {
    rootPackage.engines = { ...rootPackage.engines, node: minimum };
    updates.push({ path: 'package-lock.json', before: lockText, after: stringify(lock) });
  }

  const additions = updates
    .filter(({ before, after }) => before !== after)
    .map(({ path, after }) => ({ path, contents: Buffer.from(after).toString('base64') }));

  let sha = pr.head.sha;
  if (additions.length > 0) {
    const { createCommitOnBranch } = await github.graphql(
      `mutation ($input: CreateCommitOnBranchInput!) {
        createCommitOnBranch(input: $input) { commit { oid } }
      }`,
      {
        input: {
          branch: { repositoryNameWithOwner, branchName: pr.head.ref },
          expectedHeadOid: sha,
          message: { headline: `chore(node): align runtime with Node.js ${version}` },
          fileChanges: { additions },
        },
      }
    );
    sha = createCommitOnBranch.commit.oid;
  } else if (context.eventName === 'schedule') {
    const { data } = await github.rest.repos.getCombinedStatusForRef({ ...repo, ref: sha });
    if (data.statuses.some(({ context: name, state }) => name === statusContext && state === 'success')) {
      core.info(`Pull request #${pr.number} already passed migration CI at ${sha}.`);
      return;
    }
  }

  core.info(`Checking Node.js ${version} in pull request #${pr.number} at ${sha}.`);
  core.setOutput('sha', sha);
};
