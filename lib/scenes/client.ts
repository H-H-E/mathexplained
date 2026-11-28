import type { SceneKind } from './specs';
import type { SceneRendering } from './shared';
export type SceneRenderer = (parameters: Record<string,number>) => SceneRendering;

/** Native ESM chunks isolate lesson families; no executable model-authored code. */
export async function loadSceneRenderer(kind: SceneKind): Promise<SceneRenderer> {
  if (['counters', 'base-ten', 'array', 'number-line', 'fraction-bars', 'ratio'].includes(kind)) { const { renderArithmetic } = await import('./families/arithmetic'); return (parameters) => renderArithmetic(kind,parameters); }
  if (['balance', 'coordinate-line', 'quadratic'].includes(kind)) { const { renderAlgebra } = await import('./families/algebra'); return (parameters) => renderAlgebra(kind,parameters); }
  if (['right-triangle', 'unit-circle'].includes(kind)) { const { renderGeometry } = await import('./families/geometry'); return (parameters) => renderGeometry(kind,parameters); }
  if (['distribution', 'statistics', 'compound-interest'].includes(kind)) { const { renderStatistics } = await import('./families/statistics'); return (parameters) => renderStatistics(kind,parameters); }
  if (['derivative', 'riemann'].includes(kind)) { const { renderCalculus } = await import('./families/calculus'); return (parameters) => renderCalculus(kind,parameters); }
  throw new Error('Unknown mathematical scene');
}
