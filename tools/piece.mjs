// The map comes in pieces: the centre, in public/data, and others beside it, such as public/data/east. See src/outline.json for their outlines.
//   PIECE=east node tools/kerb-ease.mjs      the same tool, for that piece
import path from 'node:path';
import { ROOT } from './serve.mjs';
const at = process.env.PIECE || 'centre';
export const PIECE = at === 'centre' ? '' : at;
/** A file of the piece at hand, such as ground.json. */
export const data = name => path.join(ROOT, 'public/data', PIECE, name);
