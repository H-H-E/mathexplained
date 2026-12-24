"use client";
import { useMemo, useState } from "react";
type LessonRow = {id:string;title:string;grades:number[];domain:string;summary:string};
export default function StudioLibrary({items}: {items: LessonRow[]}) {
  const [grade, setGrade] = useState("all");
  const [domain, setDomain] = useState("all");
  const [query, setQuery] = useState("");
  const domains = useMemo(() => [...new Set(items.filter(x => x.grades.length).map(x => x.domain))].sort(), [items]);
  const examples = items.filter(x => x.grades.length === 0);
  const filtered = useMemo(() => items.filter(x => x.grades.length > 0 &&
    (grade === "all" || x.grades.includes(Number(grade))) &&
    (domain === "all" || x.domain === domain) &&
    (!query.trim() || query.trim().toLowerCase().split(/\s+/).every(word => (x.title+" "+x.summary+" "+x.domain).toLowerCase().includes(word)))), [items, grade,domain,query]);
  return <>
    <div className="studio-filters" aria-label="Filter guided lessons">
      <label>Grade<select value={grade} onChange={e=>setGrade(e.target.value)}>
        <option value="all">All grades</option>
        {Array.from({length:13},(_,g)=><option key={g} value={g}>{g===0?"Kindergarten":"Grade "+g}</option>)}
      </select></label>
      <label>Topic<select value={domain} onChange={e=>setDomain(e.target.value)}>
        <option value="all">All topics</option>
        {domains.map(d=><option key={d}>{d}</option>)}
      </select></label>
      <label>Find a lesson<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Fractions, slope, probability…"/></label>
    </div>
    <p className="studio-count" aria-live="polite">{filtered.length} {filtered.length===1?"lesson":"lessons"} found</p>
    <ul className="studio-cards">
      {filtered.map(x=><li key={x.id}><a href={"/learn/"+x.id+"/"}><small>{x.grades.map(g=>g===0?"K":"Grade "+g).join(" · ")} · {x.domain}</small><h2>{x.title}</h2><p>{x.summary}</p><span>Open lesson →</span></a></li>)}
    </ul>
    {!filtered.length&&<p>No match. Try another search or reset the filters.</p>}
    <details className="studio-examples" open><summary>Four original Studio demonstrations</summary>
      <ul className="studio-cards">{examples.map(x=><li key={x.id}><a href={"/learn/"+x.id+"/"}><h2>{x.title}</h2><p>{x.summary}</p><span>Open demonstration →</span></a></li>)}</ul>
    </details>
  </>;
}
