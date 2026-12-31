// pnpm replaces `workspace:^` in a packed package.json and writes the names in the order they happen to resolve. One
// source then packs into several archives, and nobody can say that npm has the one that was approved. Sorted, it packs into one.
module.exports = {
  hooks: {
    beforePacking(pkg) {
      for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
        if (pkg[field]) pkg[field] = Object.fromEntries(Object.entries(pkg[field]).sort(([a], [b]) => (a < b ? -1 : 1)));
      }
      return pkg;
    },
  },
};
