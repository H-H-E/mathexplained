'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { Scene } from '@/lib/content/schema';
import { parameterSpecs } from '@/lib/scenes/specs';
import { loadSceneRenderer } from '@/lib/scenes/client';

export default function SceneView({scene,initialSvg,initialSummary,compact=false}:{scene:Scene;initialSvg:string;initialSummary:string;compact?:boolean}){
 const id=useId().replace(/:/g,''); const [parameters,setParameters]=useState(scene.parameters);const [svg,setSvg]=useState(initialSvg);const [summary,setSummary]=useState(initialSummary);const [playing,setPlaying]=useState(false);const renderer=useRef<null|((p:Record<string,number>)=>{svg:string;summary:string})>(null);
 useEffect(()=>{let active=true;loadSceneRenderer(scene.kind).then(render=>{if(active){renderer.current=render;const result=render(parameters);setSvg(result.svg);setSummary(result.summary);}});return()=>{active=false;};},[scene.kind]);
 useEffect(()=>{if(renderer.current){const result=renderer.current(parameters);setSvg(result.svg);setSummary(result.summary);}},[parameters]);
 const specs=parameterSpecs[scene.kind];const animatedKey=scene.kind==='fraction-bars'?'scale':scene.kind==='derivative'?'h':scene.kind==='riemann'?'n':Object.keys(specs)[0];
 function change(key:string,value:number){setPlaying(false);setParameters(p=>{const next={...p,[key]:value};if(scene.kind==='fraction-bars'){if(key==='denominator')next.numerator=Math.min(next.numerator,value);if(key==='numerator')next.numerator=Math.min(value,next.denominator);}return next;});}
 function advance(){setParameters(p=>{const s=specs[animatedKey];let value=p[animatedKey]+(scene.kind==='derivative'?-s.step:s.step);if(value>s.max||value<s.min){setPlaying(false);return p;}value=Math.round(value*10000)/10000;return {...p,[animatedKey]:value};});}
 useEffect(()=>{if(!playing)return;const timer=setInterval(advance,scene.kind==='unit-circle'?80:650);return()=>clearInterval(timer);},[playing]);
 return <section className={`instrument ${compact?'instrument-compact':''}`} aria-label={scene.title}>
  <div className="instrument-top"><h2>{scene.title}</h2><span className="hand-note">change it. notice what stays.</span></div>
  <div className="scene-image" role="group" aria-label={scene.title} dangerouslySetInnerHTML={{__html:svg}}/>
  <details className="figure-zoom"><summary>Enlarge diagram</summary><p className="figure-zoom-hint">Swipe or scroll sideways to see the whole figure. The values follow your controls below.</p><div className="diagram-scroll" tabIndex={0} role="region" aria-label="Full-size mathematical diagram; scroll horizontally"><div dangerouslySetInnerHTML={{__html:svg}}/></div></details>
  <p className="scene-summary" aria-live="polite" aria-atomic="true">{summary}</p>
  <div className="scene-controls">{Object.entries(specs).map(([key,s])=><label key={key} htmlFor={`${id}-${key}`}><span>{s.label}<output htmlFor={`${id}-${key}`}>{parameters[key]}{s.unit||''}</output></span><input id={`${id}-${key}`} type="range" min={s.min} max={scene.kind==='fraction-bars'&&key==='numerator'?parameters.denominator:s.max} step={s.step} value={parameters[key]} onChange={e=>change(key,Number(e.target.value))}/></label>)}</div>
  {!compact&&<div className="scene-actions"><button className="button-secondary" onClick={()=>setPlaying(!playing)} aria-pressed={playing}>{playing?'Pause':'Play changes'}</button><button className="button-secondary" onClick={()=>{setPlaying(false);advance();}}>One step</button><button className="text-button" onClick={()=>{setPlaying(false);setParameters({...scene.parameters});}}>Reset model</button></div>}
 </section>
}

