import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { validateLesson } from '../lib/mathematics/checks';

const root = process.cwd();
const update = process.argv.includes('--write');
const directory = path.join(root,'content/lessons');
const reports = [];
for (const name of (await readdir(directory)).filter(n=>n.endsWith('.json')).sort()) {
  const file = path.join(directory,name);
  const lesson = JSON.parse(await readFile(file,'utf8'));
  const report = validateLesson(lesson);
  reports.push({ id: lesson.id, ...report });
  if (update) {
    lesson.validation = { status: report.status, checksRun: report.checksRun, notes: report.notes };
    await writeFile(file,JSON.stringify(lesson,null,2)+'\n');
  }
}
const result = { schemaVersion: 1, lessons: reports.length, passed: reports.filter(r=>r.status==='passed').length, failed: reports.filter(r=>r.status==='failed').length, checks: reports.reduce((n,r)=>n+r.checksRun,0), reports };
await mkdir(path.join(root,'content/reports'),{recursive:true});
await writeFile(path.join(root,'content/reports/math-validation.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({ lessons:result.lessons, passed:result.passed, failed:result.failed, checks:result.checks }));
for (const report of reports.filter(r=>r.status!=='passed')) console.error(report.id,report.issues);
if (!result.lessons || result.failed) process.exitCode=1;
