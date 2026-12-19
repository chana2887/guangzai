import {Display} from '../public/js/display.js';
import {SpeechBubble} from '../public/js/speech.js';
import {artwork,renderStudio,bindPet} from '../public/js/studio.js';
import {renderJourney} from '../public/js/journey.js';
import {effect,icon,renderEcho} from '../public/js/studio.js';
import {createRuntime,request} from './runtime.js';
import {configureAssets,sharedAssets} from './assets.js';
import {attachCanvas} from './paint.js';
import {makeShow,describe,other,sideName} from './story.js';
import {decoder} from './serial.js';
import {StageMovement} from './movement.js';
import manifest from '../public/animations/manifest.json' with {type:'json'};
const modules={Display,SpeechBubble,artwork,renderStudio,bindPet,renderJourney,effect,icon,renderEcho,request,makeShow,describe,other,sideName,decoder,manifest,configureAssets,sharedAssets,attachCanvas,StageMovement};
Object.assign(globalThis,modules);
configureAssets(globalThis.__GZ_MEDIA__||{},Boolean(globalThis.__GZ_OFFLINE__));

