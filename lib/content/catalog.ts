import fs from 'node:fs';
import path from 'node:path';
import { LessonSchema, type Lesson } from './schema';

export function getLessons(): Lesson[] {
  const directory=path.join(process.cwd(),'content','lessons');
  if(!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).filter(file=>file.endsWith('.json')).sort().map(file=>LessonSchema.parse(JSON.parse(fs.readFileSync(path.join(directory,file),'utf8')))).sort((a,b)=>Math.min(...a.grades)-Math.min(...b.grades)||a.title.localeCompare(b.title));
}
export function getLesson(id:string) { return getLessons().find(lesson=>lesson.id===id); }
export function gradeLabel(grades:number[]) { return grades.map(g=>g===0?'K':String(g)).join(', '); }

