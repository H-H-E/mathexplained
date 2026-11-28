'use client';
import {useMemo,useState} from 'react';
export type CatalogItem={id:string;title:string;subtitle:string;route:string;grades:number[];domain:string;minutes:number;svg:string;search:string;courseIds:string[]};
export default function Catalog({lessons,initialQuery='',initialGrade='',initialDomain='',limit}:{lessons:CatalogItem[];initialQuery?:string;initialGrade?:string;initialDomain?:string;limit?:number}){
 const[query,setQuery]=useState(initialQuery);const[grade,setGrade]=useState(initialGrade);const[domain,setDomain]=useState(initialDomain);
 const domains=[...new Set(lessons.map(l=>l.domain))].sort();
 const filtered=useMemo(()=>{const words=query.toLowerCase().replace(/[^a-z0-9\s-]/g,' ').split(/\s+/).filter(w=>w.length>1&&!['how','why','the','does','explain','show','what','with','are','can','you','work','me','make','all','every','missing'].includes(w));return lessons.filter(l=>(grade===''||l.grades.includes(Number(grade)))&&(!domain||l.domain===domain)&&words.every(w=>l.search.includes(w)));},[lessons,query,grade,domain]);
 const visible=limit?filtered.slice(0,limit):filtered;
 return <div className="catalog"><form className="catalog-filters" role="search" onSubmit={e=>e.preventDefault()}><label className="search-label"><span>What would you like to understand?</span><input type="search" placeholder="Try “why fractions are equal” or “derivative”" value={query} onChange={e=>setQuery(e.target.value)}/></label><label><span>Grade</span><select value={grade} onChange={e=>setGrade(e.target.value)}><option value="">All grades</option>{Array.from({length:13},(_,i)=><option key={i} value={i}>{i===0?'Kindergarten':'Grade '+i}</option>)}</select></label><label><span>Topic</span><select value={domain} onChange={e=>setDomain(e.target.value)}><option value="">All topics</option>{domains.map(d=><option key={d} value={d}>{d.replaceAll('-',' ')}</option>)}</select></label></form>
 <p className="results-count" role="status">{filtered.length} {filtered.length===1?'explanation':'explanations'}{query?' matching your question':''}{limit&&filtered.length>limit?` · showing ${limit}`:''}</p>
 <div className="lesson-grid">{visible.map(l=><a className="lesson-preview" href={l.route} key={l.id}><div className="lesson-thumbnail" aria-hidden="true" dangerouslySetInnerHTML={{__html:l.svg}}/><div className="lesson-meta"><span>{l.grades.includes(0)?'K':`Grade ${l.grades.join(', ')}`}</span><span>{l.minutes} min</span></div><h3>{l.title}</h3><p>{l.subtitle}</p></a>)}</div>
 {limit&&filtered.length>limit&&<p style={{marginTop:24}}><a className="underlined-link" href={`/topics/?q=${encodeURIComponent(query)}&grade=${encodeURIComponent(grade)}&domain=${encodeURIComponent(domain)}`}>See all {filtered.length} matching explanations</a></p>}
 {!filtered.length&&<div className="empty-state"><h3>This question needs another explanation.</h3><p>Try a shorter phrase, choose another grade, or request a new lesson.</p><button className="button-secondary" onClick={()=>{setQuery('');setGrade('');setDomain('');}}>Show all explanations</button><a className="button" href={`/generate/?q=${encodeURIComponent(query)}`}>Request this idea</a></div>}
 </div>
}

