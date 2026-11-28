export const sceneKinds = ['counters','base-ten','array','number-line','fraction-bars','ratio','balance','coordinate-line','quadratic','right-triangle','unit-circle','distribution','statistics','compound-interest','derivative','riemann'] as const;
export type SceneKind = typeof sceneKinds[number];
export type ParameterSpec = { label: string; min: number; max: number; step: number; initial: number; unit?: string };
export const parameterSpecs: Record<SceneKind,Record<string,ParameterSpec>> = {
  counters: {count:{label:'First collection',min:0,max:20,step:1,initial:8},compare:{label:'Second collection',min:0,max:20,step:1,initial:5}},
  'base-ten': {value:{label:'Number',min:0,max:999,step:1,initial:137}},
  array: {rows:{label:'Rows',min:1,max:12,step:1,initial:3},columns:{label:'Columns',min:1,max:12,step:1,initial:4}},
  'number-line': {start:{label:'Starting number',min:-10,max:10,step:1,initial:2},change:{label:'Change',min:-10,max:10,step:1,initial:3}},
  'fraction-bars': {numerator:{label:'Shaded parts',min:0,max:12,step:1,initial:1},denominator:{label:'Equal parts',min:1,max:12,step:1,initial:2},scale:{label:'Subdivisions per part',min:1,max:6,step:1,initial:3}},
  ratio: {a:{label:'First quantity',min:1,max:10,step:1,initial:2},b:{label:'Second quantity',min:1,max:10,step:1,initial:3},scale:{label:'Scale factor',min:1,max:10,step:1,initial:4}},
  balance: {coefficient:{label:'Copies of x',min:1,max:8,step:1,initial:2},constant:{label:'Constant term',min:-10,max:10,step:1,initial:3},target:{label:'Right side',min:-20,max:30,step:1,initial:11}},
  'coordinate-line': {slope:{label:'Slope m',min:-3,max:3,step:0.25,initial:2},intercept:{label:'Intercept b',min:-5,max:5,step:0.25,initial:1}},
  quadratic: {a:{label:'Vertical scale a',min:-3,max:3,step:0.25,initial:1},h:{label:'Horizontal shift h',min:-4,max:4,step:0.25,initial:0},k:{label:'Vertical shift k',min:-4,max:4,step:0.25,initial:0}},
  'right-triangle': {a:{label:'Horizontal leg a',min:1,max:8,step:0.25,initial:3},b:{label:'Vertical leg b',min:1,max:8,step:0.25,initial:4}},
  'unit-circle': {angle:{label:'Angle θ',min:0,max:360,step:1,initial:45,unit:'°'}},
  distribution: {trials:{label:'Independent trials n',min:1,max:12,step:1,initial:6},probability:{label:'Success probability p',min:0,max:1,step:0.05,initial:0.5}},
  statistics: Object.fromEntries([1,2,3,4,5].map(i=>['value'+i,{label:'Observation '+i,min:0,max:20,step:1,initial:i+1}])),
  'compound-interest': {principal:{label:'Starting amount',min:100,max:10000,step:100,initial:1000,unit:'$'},rate:{label:'Annual interest rate',min:0,max:20,step:0.25,initial:5,unit:'%'},years:{label:'Years',min:1,max:30,step:1,initial:10}},
  derivative: {x:{label:'Point x',min:-3,max:3,step:0.25,initial:1},h:{label:'Point separation h',min:0.02,max:2,step:0.02,initial:1}},
  riemann: {n:{label:'Number of rectangles',min:1,max:60,step:1,initial:6},b:{label:'Upper bound b',min:0.5,max:4,step:0.1,initial:3}}
};
