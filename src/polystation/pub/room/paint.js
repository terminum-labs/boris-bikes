// The printed, glazed and embossed layers are painted away from the game's own thread, so the street does not stutter while you ride up to the pub.
import { sheets, lettering } from './textures.js';
import { maps } from './maps.js';
const flat = c => createImageBitmap(c, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }); // the graphics card wants them bottom row first
onmessage = async ({ data }) => { if (!data) return; try { const px = sheets(data), mp = await maps(px, data.scans), gold = await flat(lettering()); postMessage({ px, mp, gold }, [px.buffer, mp.buffer, gold]); } catch (e) { postMessage({ failed: String(e) }); } };
