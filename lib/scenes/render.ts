import type { SceneKind } from './specs';
import type { SceneRendering } from './shared';
export type { SceneRendering } from './shared';
export { formatNumber } from './shared';
import { renderArithmetic } from './families/arithmetic';
import { renderAlgebra } from './families/algebra';
import { renderGeometry } from './families/geometry';
import { renderStatistics } from './families/statistics';
import { renderCalculus } from './families/calculus';

/** Server entry point. Browsers use client.ts to load only one family. */
export function renderScene(kind: SceneKind, parameters: Record<string,number>): SceneRendering {
  if (['counters', 'base-ten', 'array', 'number-line', 'fraction-bars', 'ratio'].includes(kind)) return renderArithmetic(kind,parameters);
  if (['balance', 'coordinate-line', 'quadratic'].includes(kind)) return renderAlgebra(kind,parameters);
  if (['right-triangle', 'unit-circle'].includes(kind)) return renderGeometry(kind,parameters);
  if (['distribution', 'statistics', 'compound-interest'].includes(kind)) return renderStatistics(kind,parameters);
  if (['derivative', 'riemann'].includes(kind)) return renderCalculus(kind,parameters);
  throw new Error('Unknown mathematical scene');
}
export const sceneSvg = renderScene;
