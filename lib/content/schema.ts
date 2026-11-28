import { z } from 'zod';

export const SCHEMA_VERSION = 1 as const;
export { sceneKinds, parameterSpecs } from '../scenes/specs';
export type { SceneKind, ParameterSpec } from '../scenes/specs';
import { sceneKinds, parameterSpecs } from '../scenes/specs';
export const MathCheckSchema = z.discriminatedUnion('kind',[
  z.object({kind:z.literal('numeric'),expression:z.string().min(1).max(500),expected:z.number().finite(),tolerance:z.number().min(0).max(0.1).optional()}).strict(),
  z.object({kind:z.literal('identity'),left:z.string().min(1).max(500),right:z.string().min(1).max(500),samples:z.array(z.record(z.string().regex(/^[a-z][a-z0-9_]*$/i),z.number().finite())).min(1).max(50),tolerance:z.number().min(0).max(0.1).optional()}).strict()
]);
export type MathCheck = z.infer<typeof MathCheckSchema>;
export const SceneSchema = z.object({
  kind:z.enum(sceneKinds),title:z.string().min(3).max(160),description:z.string().min(10).max(1500),parameters:z.record(z.string(),z.number().finite())
}).strict().superRefine((scene,ctx)=>{
  const spec=parameterSpecs[scene.kind];
  for(const key of Object.keys(scene.parameters)) if(!Object.prototype.hasOwnProperty.call(spec,key)) ctx.addIssue({code:'custom',path:['parameters',key],message:'Unknown scene parameter'});
  for(const [key,p] of Object.entries(spec)) {
    const value=scene.parameters[key];
    if(value===undefined||value<p.min||value>p.max||Math.abs((value-p.min)/p.step-Math.round((value-p.min)/p.step))>1e-7) ctx.addIssue({code:'custom',path:['parameters',key],message:'Parameter outside its mathematical bounds or step'});
  }
  if(scene.kind==='fraction-bars' && scene.parameters.numerator>scene.parameters.denominator) ctx.addIssue({code:'custom',path:['parameters','numerator'],message:'Part-whole model numerator must not exceed denominator'});
});
export type Scene = z.infer<typeof SceneSchema>;
export const LessonSchema = z.object({
  schemaVersion:z.literal(1), id:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  title:z.string().min(3).max(120), subtitle:z.string().min(5).max(240),
  route:z.string().regex(/^\/lessons\/(?:k|grade-(?:[1-9]|1[0-2])|extension)\/[a-z0-9-]+\/[a-z0-9-]+\/$/),
  sourceConceptIds:z.array(z.string().min(1).max(100)).min(1).max(12), grades:z.array(z.number().int().min(0).max(12)).min(1).max(13),
  domain:z.string().min(2).max(80), estimatedMinutes:z.number().int().min(2).max(60),
  learningObjectives:z.array(z.string().min(10).max(400)).min(1).max(5),hook:z.string().min(10).max(800),intuition:z.string().min(30).max(4000),
  formalDefinition:z.object({text:z.string().min(20).max(2500),notation:z.string().min(1).max(800)}).strict(),
  scene:SceneSchema,
  workedExamples:z.array(z.object({prompt:z.string().min(5).max(800),steps:z.array(z.string().min(3).max(900)).min(2).max(12),answer:z.string().min(1).max(500),checks:z.array(MathCheckSchema).min(1).max(20)}).strict()).min(1).max(5),
  practice:z.array(z.object({id:z.string().regex(/^[a-z0-9-]+$/),prompt:z.string().min(5).max(800),answer:z.number().finite(),tolerance:z.number().min(0).max(0.1),unit:z.string().max(40).optional(),level:z.enum(['warmup','apply','challenge']),hint:z.string().min(5).max(600),explanation:z.string().min(15).max(1500),checks:z.array(MathCheckSchema).min(1).max(12)}).strict()).min(3).max(12),
  misconceptions:z.array(z.object({claim:z.string().min(5).max(500),correction:z.string().min(10).max(1200)}).strict()).min(1).max(5),
  connections:z.array(z.string().regex(/^[a-z0-9-]+$/)).max(12),
  challenge:z.object({prompt:z.string().min(10).max(1000),hint:z.string().min(10).max(1000)}).strict(),
  sourceReferences:z.array(z.object({title:z.string().min(3).max(200),url:z.string().url().refine(s=>s.startsWith('https://'),'HTTPS source required')}).strict()).min(1).max(12),
  validation:z.object({status:z.enum(['pending','passed','needs-review','failed']),notes:z.array(z.string()).optional(),checksRun:z.number().int().nonnegative().optional(),reviewedBy:z.string().optional()}).strict()
}).strict();
export type Lesson = z.infer<typeof LessonSchema>;
