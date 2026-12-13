/**
 * The registry of language packs. Adding a language = one pack file next to this one, plus its slot below: replace
 * the two `// slot: <code>` comments (one import, one list entry) with the real lines. Nothing else in src/ changes.
 * Recipe: docs/ADDING_A_LANGUAGE.md.
 *
 * Each language has its own slot with an untouched line after it, so several people can add languages at the same
 * time and git merges their branches without a conflict. Do not reorder or remove the `// --` lines.
 */
import type { LangPack } from '../pack';
import { te } from './te';
// --
import { ta } from './ta';
// --
import { ml } from './ml';
// --
import { gu } from './gu';
// --
import { pa } from './pa';
// --
import { od } from './od';
// --

export const EXTRA_PACKS: LangPack[] = [
  te,
  // --
  ta,
  // --
  ml,
  // --
  gu,
  // --
  pa,
  // --
  od,
  // --
];
