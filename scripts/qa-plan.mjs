const checks = ['check:solver-sourcemaps', 'typecheck', 'typecheck:e2e', 'test:unit'];
const browsers = {
  '--ci-desktop': ['chromium', 'webkit'],
  '--ci-mobile': ['mobile-chrome', 'mobile-webkit'],
};

// Without a CI group, run every project defined in the Playwright config.
export function qaPlan(args) {
  const [group] = args;
  if (args.length && (args.length !== 1 || !Object.hasOwn(browsers, group))) {
    throw new Error('Use npm run qa:check, optionally with -- --ci-desktop or -- --ci-mobile');
  }
  const projects = group ? browsers[group].map(name => `--project=${name}`) : [];
  return [
    ...(group === '--ci-mobile' ? [] : checks.map(script => ({ script, args: [] }))),
    { script: 'test:e2e', args: projects.length ? ['--', ...projects] : [] },
  ];
}
