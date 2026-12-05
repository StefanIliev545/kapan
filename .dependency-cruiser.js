/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Runtime import cycles can read uninitialized values during module evaluation',
      from: {},
      to: {
        circular: true
      }
    },
    {
      name: 'resolve-app-aliases',
      severity: 'error',
      from: {},
      to: { path: '^~~/', couldNotResolve: true }
    }
  ],
  options: {
    doNotFollow: {
      path: 'node_modules'
    },
    // Check runtime edges after TypeScript erases type imports, including legacy imports
    // in the generated deployment data.
    tsPreCompilationDeps: false,
    tsConfig: {
      fileName: require.resolve('./packages/nextjs/tsconfig.json')
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default']
    },
    reporterOptions: {
      dot: {
        collapsePattern: 'node_modules/[^/]+'
      }
    }
  }
};
