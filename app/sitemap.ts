import type {MetadataRoute} from 'next';
import {getLessons} from '@/lib/content/catalog';
export default function sitemap():MetadataRoute.Sitemap{const base=process.env.NEXT_PUBLIC_SITE_URL||'https://mathexplained.vercel.app';return ['','/topics/','/curriculum/','/generate/',...getLessons().map(l=>l.route)].map(route=>({url:base+route,changeFrequency:'weekly' as const,priority:route===''?1:0.7}));}

