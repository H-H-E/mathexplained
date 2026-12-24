import { notFound } from "next/navigation";
import { findStudioLesson, studioManifest } from "@/lib/studio/catalog";
import StudioPlayer from "@/lib/studio/player/StudioPlayer";
export const dynamicParams = false;
export const generateStaticParams = () => studioManifest.items.map(({id}) => ({skillId: id}));
export async function generateMetadata({params}: {params: Promise<{skillId: string}>}) {
  const {skillId} = await params;
  const row = studioManifest.items.find(x => x.id === skillId);
  return { title: row?.title ?? "Guided lesson", description: row?.summary, robots: {index: false, follow: true} };
}
export default async function LearnLesson({params}: {params: Promise<{skillId: string}>}) {
  const {skillId} = await params;
  const lesson = findStudioLesson(skillId);
  if (!lesson) notFound();
  return <main id="main"><StudioPlayer lesson={lesson}/><p className="studio-beta-note">Preview lesson. Captions are available; the recorded narration and educator review are still in progress.</p></main>;
}
