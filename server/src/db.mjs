import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_RECIPES } from './data/recipes-seed.mjs';
import { INGREDIENTS_CATALOG } from './data/ingredients-catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.resolve(__dirname, '../data/showa.db');

export function createDatabase(dbPath = process.env.SHOWA_DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS recipes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      cook_time INTEGER NOT NULL,
      difficulty TEXT NOT NULL,
      base_servings INTEGER NOT NULL DEFAULT 2,
      spiciness TEXT NOT NULL DEFAULT '不辣',
      richness TEXT NOT NULL DEFAULT '適中',
      mood_tags_json TEXT NOT NULL DEFAULT '[]',
      holiday_tags_json TEXT NOT NULL DEFAULT '[]',
      ingredients_json TEXT NOT NULL DEFAULT '[]',
      seasonings_json TEXT NOT NULL DEFAULT '[]',
      steps_json TEXT NOT NULL DEFAULT '[]',
      image_url TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pantry_items (
      ingredient_key TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL,
      category TEXT NOT NULL,
      default_unit TEXT NOT NULL,
      is_seasoning INTEGER NOT NULL DEFAULT 0,
      has_item INTEGER NOT NULL DEFAULT 0,
      partial_amount REAL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_id TEXT NOT NULL,
      servings INTEGER NOT NULL DEFAULT 2,
      day_of_week TEXT NOT NULL DEFAULT 'unassigned',
      meal_slot TEXT NOT NULL DEFAULT 'any',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shopping_checks (
      ingredient_key TEXT PRIMARY KEY,
      checked INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS favorites_notes (
      recipe_id TEXT PRIMARY KEY,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed 100 built-in recipes if empty
  const recipeCount = db.prepare('SELECT COUNT(*) AS cnt FROM recipes WHERE is_custom = 0').get().cnt;
  if (recipeCount === 0) {
    const insertRecipe = db.prepare(`
      INSERT INTO recipes (
        id, title, cuisine, category, description, cook_time, difficulty,
        base_servings, spiciness, richness, mood_tags_json, holiday_tags_json,
        ingredients_json, seasonings_json, steps_json, image_url, is_custom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);
    db.exec('BEGIN');
    try {
      for (const r of SEED_RECIPES) {
        insertRecipe.run(
          r.id,
          r.title,
          r.cuisine,
          r.category,
          r.description,
          r.cookTime,
          r.difficulty,
          r.baseServings,
          r.spiciness,
          r.richness,
          JSON.stringify(r.moodTags),
          JSON.stringify(r.holidayTags),
          JSON.stringify(r.ingredients),
          JSON.stringify(r.seasonings),
          JSON.stringify(r.steps),
          r.imageUrl
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } else {
    const syncBuiltIn = db.prepare(`
      UPDATE recipes
      SET image_url = ?, title = ?, description = ?, category = ?,
          ingredients_json = ?, seasonings_json = ?, steps_json = ?
      WHERE id = ? AND is_custom = 0 AND image_url NOT LIKE '/uploads/%'
    `);
    db.exec('BEGIN');
    try {
      for (const r of SEED_RECIPES) {
        syncBuiltIn.run(
          r.imageUrl,
          r.title,
          r.description,
          r.category,
          JSON.stringify(r.ingredients),
          JSON.stringify(r.seasonings),
          JSON.stringify(r.steps),
          r.id
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Seed Emoji pantry catalog if empty (pre-check a few universal staples for immediate UX clarity)
  const pantryCount = db.prepare('SELECT COUNT(*) AS cnt FROM pantry_items').get().cnt;
  if (pantryCount === 0) {
    const defaultChecked = new Set([
      'egg', 'garlic', 'scallion', 'onion', 'rice',
      'soy_sauce', 'salt', 'sugar', 'cooking_oil', 'white_pepper', 'rice_wine', 'sesame_oil',
    ]);
    const insertPantry = db.prepare(`
      INSERT INTO pantry_items (
        ingredient_key, name, emoji, category, default_unit, is_seasoning, has_item, partial_amount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
    `);
    db.exec('BEGIN');
    try {
      for (const item of INGREDIENTS_CATALOG) {
        insertPantry.run(
          item.key,
          item.name,
          item.emoji,
          item.category,
          item.defaultUnit,
          item.isSeasoning ? 1 : 0,
          defaultChecked.has(item.key) ? 1 : 0
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return db;
}

export function hydrateRecipe(row, favRow = null) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    cuisine: row.cuisine,
    category: row.category,
    description: row.description,
    cookTime: row.cook_time,
    difficulty: row.difficulty,
    baseServings: row.base_servings,
    spiciness: row.spiciness,
    richness: row.richness,
    moodTags: JSON.parse(row.mood_tags_json || '[]'),
    holidayTags: JSON.parse(row.holiday_tags_json || '[]'),
    ingredients: JSON.parse(row.ingredients_json || '[]'),
    seasonings: JSON.parse(row.seasonings_json || '[]'),
    steps: JSON.parse(row.steps_json || '[]'),
    imageUrl: row.image_url,
    isCustom: Boolean(row.is_custom),
    createdAt: row.created_at,
    isFavorite: Boolean(favRow?.is_favorite),
    note: favRow?.note || '',
  };
}

export function getAllRecipes(db) {
  const rows = db.prepare('SELECT * FROM recipes').all();
  const favRows = db.prepare('SELECT * FROM favorites_notes').all();
  const favMap = new Map(favRows.map((f) => [f.recipe_id, f]));
  const cuisineRank = { 台式: 0, 日式: 1, 韓式: 2, 泰式: 3 };
  const recipes = rows.map((row) => hydrateRecipe(row, favMap.get(row.id)));

  recipes.sort((a, b) => {
    if (a.isCustom !== b.isCustom) return a.isCustom ? -1 : 1;
    if (a.isCustom && b.isCustom) return (b.createdAt || '').localeCompare(a.createdAt || '');
    const numA = parseInt(a.id.split('-')[1] || '999', 10);
    const numB = parseInt(b.id.split('-')[1] || '999', 10);
    if (numA !== numB) return numA - numB;
    return (cuisineRank[a.cuisine] ?? 9) - (cuisineRank[b.cuisine] ?? 9);
  });

  return recipes;
}
