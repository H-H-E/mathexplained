import {getLessons} from './catalog';
import {renderScene} from '../scenes/render';
import manifest from '../../content/manifest.json';
export function getCatalogItems(){return getLessons().map(l=>{const concepts=manifest.concepts.filter(c=>l.sourceConceptIds.includes(c.id));return {id:l.id,title:l.title,subtitle:l.subtitle,route:l.route,grades:l.grades,domain:l.domain,minutes:l.estimatedMinutes,svg:renderScene(l.scene.kind,l.scene.parameters).svg,search:[l.title,l.subtitle,l.domain,...l.learningObjectives,...concepts.flatMap(c=>[c.title,...c.aliases])].join(' ').toLowerCase(),courseIds:concepts.map(c=>c.courseId)};});}

