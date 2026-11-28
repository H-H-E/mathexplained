import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateLesson } from '../../lib/mathematics/checks';
import { LessonSchema } from '../../lib/content/schema';

const lessons=fs.readdirSync('content/lessons').filter(f=>f.endsWith('.json')).map(file=>JSON.parse(fs.readFileSync(path.join('content/lessons',file),'utf8')));

test('the complete authored collection has valid, checked worked examples and practice',()=>{
  assert.ok(lessons.length>=38);
  assert.deepEqual([...new Set(lessons.flatMap(l=>l.grades))].sort((a,b)=>Number(a)-Number(b)),Array.from({length:13},(_,i)=>i));
  for(const lesson of lessons){
    assert.equal(LessonSchema.safeParse(lesson).success,true,lesson.id);
    const result=validateLesson(lesson);
    assert.equal(result.status,'passed',`${lesson.id}: ${result.issues.join('; ')}`);
    assert.ok(result.checksRun>=8,lesson.id);
  }
});

test('lesson routes, identifiers and connections remain unique and resolve',()=>{
  const ids=new Set(lessons.map(l=>l.id));
  assert.equal(ids.size,lessons.length);
  assert.equal(new Set(lessons.map(l=>l.route)).size,lessons.length);
  for(const lesson of lessons){
    for(const id of lesson.connections) assert.ok(ids.has(id),`${lesson.id} links to missing ${id}`);
    const grade=Math.min(...lesson.grades);
    assert.ok(lesson.route.startsWith(`/lessons/${grade===0?'k':`grade-${grade}`}/`),lesson.id);
  }
});

test('model-declared passed status cannot override a wrong numerical claim',()=>{
  const lesson=structuredClone(lessons[0]);
  lesson.validation.status='passed';
  const claim=lesson.workedExamples[0].checks.find((c:{kind:string})=>c.kind==='numeric');
  claim.expected+=17;
  assert.equal(validateLesson(lesson).status,'failed');
});

test('the grader answer must be independently linked to a checked numeric result',()=>{
  const lesson=structuredClone(lessons[0]);
  lesson.practice[0].answer+=17;
  assert.equal(validateLesson(lesson).status,'failed');
});

test('scene domain violations fail validation before any renderer sees them',()=>{
  const lesson=structuredClone(lessons.find(l=>l.scene.kind==='fraction-bars'));
  lesson.scene.parameters.denominator=0;
  assert.equal(validateLesson(lesson).status,'failed');
  lesson.scene.parameters.denominator=2;
  lesson.scene.parameters.numerator=3;
  assert.equal(validateLesson(lesson).status,'failed');
});

test('authored proportions and practice use precise answers without implicit rounding',()=>{
  for(const lesson of lessons) for(const question of lesson.practice){
    assert.ok(question.tolerance<=1e-8,`${lesson.id}/${question.id} accepts too much error`);
    assert.ok(question.checks.some((c:{kind:string,expected?:number})=>c.kind==='numeric' && c.expected===question.answer));
  }
});
