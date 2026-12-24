import { studioManifest } from "@/lib/studio/catalog";
import StudioLibrary from "./StudioLibrary";
import "./studio-library.css";
export const metadata = { title: "Guided whiteboard lessons", description:"281 interactive, captioned mathematics lessons from Kindergarten to Grade 12.", robots:{index:false,follow:true} };
export default function LearnIndex() {
  return <main id="main" className="section-shell studio-library">
    <header className="studio-hero">
      <p className="studio-kicker">MATH EXPLAINED / GUIDED STUDIO</p>
      <h1>See the idea.<br/><em>Then make it yours.</em></h1>
      <p>Watch a whiteboard build, take a turn, and try a fresh problem by yourself. Explore 281 lessons across the BC curriculum.</p>
      <p className="studio-beta-note"><strong>Early preview.</strong> Automated mathematical and runtime checks passed; educator and visual review are underway. Narration is currently shown as captions, not recorded audio.</p>
    </header>
    <StudioLibrary items={studioManifest.items.map(({id,title,grades,domain,summary})=>({id,title,grades,domain,summary}))}/>
  </main>;
}
