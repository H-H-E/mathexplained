import { LessonSchema, type Lesson } from '../content/schema';
import { approximatelyEqual, evaluateExpression, runMathCheck, type CheckResult } from './evaluate';
export { evaluateExpression, approximatelyEqual, checkNumericAnswer, runMathCheck } from './evaluate';

export type LessonValidation = {
  status: 'passed' | 'failed' | 'needs-review';
  checks: (CheckResult & { location: string })[];
  checksRun: number;
  issues: string[];
  notes: string[];
};

/** Validate the structured claims independently of a model's own validation field. */
export function validateLesson(input: unknown): LessonValidation {
  const parsed = LessonSchema.safeParse(input);
  const notes = [
    'Structured numerical claims and scene parameter domains were checked deterministically.',
    'Sampled identities are numerical evidence, not proofs. Prose, pedagogy and general proofs require editorial review.',
    'Practice grading checks a numerical result; it does not assess the learner’s explanation or infer a knowledge gap.',
  ];
  if (!parsed.success) return {
    status: 'failed', checks: [], checksRun: 0,
    issues: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`), notes,
  };
  const lesson: Lesson = parsed.data;
  const checks: LessonValidation['checks'] = [];
  lesson.workedExamples.forEach((example,index) => {
    example.checks.forEach((check,j) => runMathCheck(check).forEach(result => checks.push({ ...result, location: `workedExamples.${index}.checks.${j}` })));
  });
  lesson.practice.forEach((practice,index) => {
    practice.checks.forEach((check,j) => runMathCheck(check).forEach(result => checks.push({ ...result, location: `practice.${index}.checks.${j}` })));
    const answerCheck = practice.checks.some(check => check.kind === 'numeric' && approximatelyEqual(check.expected, practice.answer, Math.min(check.tolerance ?? 1e-9, practice.tolerance)));
    checks.push({ passed: answerCheck, label: 'The graded answer has a matching deterministic numeric check.', location: `practice.${index}.answer`, expected: practice.answer });
  });
  const practiceIds = lesson.practice.map(p => p.id);
  checks.push({ passed: new Set(practiceIds).size === practiceIds.length, label: 'Practice identifiers are unique within the lesson.', location: 'practice' });
  const failures = checks.filter(check => !check.passed);
  return { status: failures.length ? 'failed' : 'passed', checks, checksRun: checks.length, issues: failures.map(f => `${f.location}: ${f.reason ?? f.label}`), notes };
}

export const validateLessonMath = validateLesson;

/** Schema-validated numeric claims are still subject to supported real-domain constraints. */
export function validateNumericClaim(expression: string, expected: number, tolerance = 1e-9): boolean {
  try { return approximatelyEqual(evaluateExpression(expression), expected, tolerance); }
  catch { return false; }
}
