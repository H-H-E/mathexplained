import manifest from '../content/manifest.json';
console.log(JSON.stringify({sourceCommit:manifest.source.commit,...manifest.coverage,conceptsNotYetCoveredCount:manifest.coverage.conceptsNotYetCovered.length,diagnostics:manifest.diagnostics},null,2));
