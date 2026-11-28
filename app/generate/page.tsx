import GeneratePanel from '@/components/lessons/GeneratePanel';
export const metadata={title:'Make an explainer'};
export default async function Generate({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const params=await searchParams;return <main id="main" className="section-shell"><div className="page-title"><h1>What isn’t clicking yet?</h1><p>Ask for an explanation. Find one that already works, or turn the question into a new model you can manipulate.</p></div><GeneratePanel initialPrompt={typeof params.q==='string'?params.q:''} initialConcept={typeof params.concept==='string'?params.concept:''}/></main>}

