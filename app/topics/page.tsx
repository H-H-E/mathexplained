import Catalog from '@/components/lessons/Catalog';
import {getCatalogItems} from '@/lib/content/catalog-items';
export const metadata={title:'The lesson library'};
export default async function Topics({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const p=await searchParams;return <main id="main" className="section-shell catalogue-page"><div className="page-title"><h1>The lesson library.</h1><p>Find an idea, open its model, and ask what happens if you change it.</p></div><Catalog lessons={getCatalogItems()} initialQuery={typeof p.q==='string'?p.q:''} initialGrade={typeof p.grade==='string'?p.grade:''} initialDomain={typeof p.domain==='string'?p.domain:''}/></main>}

