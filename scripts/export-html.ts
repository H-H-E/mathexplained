import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';
import {getLessons} from '../lib/content/catalog';
import {renderLessonHtml} from '../lib/rendering/lesson-html';
import {validateLesson} from '../lib/mathematics/checks';
import {spawnSync} from 'node:child_process';
const root=process.cwd();
const sync=spawnSync(process.execPath,['--import','tsx','scripts/sync-curriculum.ts'],{stdio:'inherit'});if(sync.status!==0)process.exit(sync.status||1);
const lessons=getLessons();const routes=new Set<string>();
await fs.mkdir(path.join(root,'public/runtime'),{recursive:true});await fs.mkdir(path.join(root,'public/fonts'),{recursive:true});
for(const [family,weights] of [['ibm-plex-sans',[400,600]],['lora',[400,600]],['caveat',[500]]] as const){for(const weight of weights){const file=`${family}-latin-${weight}-normal.woff2`;await fs.copyFile(path.join(root,'node_modules/@fontsource',family,'files',file),path.join(root,'public/fonts',file));}await fs.copyFile(path.join(root,'node_modules/@fontsource',family,'LICENSE'),path.join(root,'public/fonts',`LICENSE-${family}.txt`));}
await build({entryPoints:['lib/runtime/lesson.ts'],outdir:'public/runtime',bundle:true,format:'esm',splitting:true,minify:true,target:['es2022'],chunkNames:'chunks/[name]-[hash]',legalComments:'linked',metafile:true}).then(async r=>fs.writeFile('content/reports/runtime-bundle.json',JSON.stringify({schemaVersion:1,outputs:Object.fromEntries(Object.entries(r.metafile!.outputs).map(([k,v])=>[k,{bytes:v.bytes,imports:v.imports}]))},null,2)+'\n'));
for(const lesson of lessons){if(routes.has(lesson.route))throw new Error('Duplicate lesson route '+lesson.route);routes.add(lesson.route);const result=validateLesson(lesson);if(result.status!=='passed')throw new Error('Refusing invalid lesson '+lesson.id);const relative=lesson.route.replace(/^\//,'');const directory=path.resolve(root,'public',relative);if(!directory.startsWith(path.join(root,'public/lessons/')))throw new Error('Unsafe lesson path');await fs.mkdir(directory,{recursive:true});await fs.writeFile(path.join(directory,'index.html'),renderLessonHtml(lesson));}
await fs.writeFile('content/reports/html-export.json',JSON.stringify({schemaVersion:1,lessonCount:lessons.length,routes:[...routes],validation:'passed'},null,2)+'\n');
// Requalify evidence after assets and HTML exist, including a clean deployment checkout.
const finalSync=spawnSync(process.execPath,['--import','tsx','scripts/sync-curriculum.ts'],{stdio:'inherit'});if(finalSync.status!==0)process.exit(finalSync.status||1);
console.log(`Exported ${lessons.length} independently addressable HTML lessons and split browser runtime.`);

