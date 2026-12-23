// Stops `npm publish` in a package's folder. Only pnpm rewrites `workspace:^` and applies `publishConfig.exports`: without
// them npm would take the version, and nobody could install it. `scripts/publish.sh` hands npm a tarball packed by pnpm,
// for which npm runs no script. npm started by pnpm inherits its user agent, so the program is asked too.
if (!process.env.npm_config_user_agent?.startsWith('pnpm/') || process.env.npm_execpath?.endsWith('npm-cli.js')) {
  console.error('Publish with pnpm, from the root: pnpm --filter <name> publish --access public');
  process.exit(1);
}
