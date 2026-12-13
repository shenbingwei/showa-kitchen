import { TAIWANESE_RECIPES } from './recipes-taiwanese.mjs';
import { JAPANESE_RECIPES } from './recipes-japanese.mjs';
import { KOREAN_RECIPES } from './recipes-korean.mjs';
import { THAI_RECIPES } from './recipes-thai.mjs';

export const SEED_RECIPES = [
  ...TAIWANESE_RECIPES,
  ...JAPANESE_RECIPES,
  ...KOREAN_RECIPES,
  ...THAI_RECIPES,
];

if (SEED_RECIPES.length !== 100) {
  throw new Error(`Expected exactly 100 seed recipes, got ${SEED_RECIPES.length}`);
}
