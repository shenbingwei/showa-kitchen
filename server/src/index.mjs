import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createDatabase, getAllRecipes, hydrateRecipe } from './db.mjs';
import { INGREDIENTS_CATALOG, CATALOG_MAP } from './data/ingredients-catalog.mjs';
import { getHolidayRecommendations } from './services/holidays.mjs';
import { recommendRecipesByPantry, buildShoppingList } from './services/shopping.mjs';
import { handleAiChat } from './services/ai-chef.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');
const UPLOADS_DIR = path.resolve(__dirname, '../uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, baseDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(baseDir, safePath);
  if (!fullPath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const headers = { 'Content-Type': contentType };
  if (safePath === 'sw.js') {
    headers['Cache-Control'] = 'no-cache';
    headers['Service-Worker-Allowed'] = '/';
  } else if (ext === '.jpg' || ext === '.png' || ext === '.webp' || ext === '.svg') {
    headers['Cache-Control'] = 'public, max-age=86400';
  } else {
    headers['Cache-Control'] = 'no-cache';
  }
  res.writeHead(200, headers);
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

function getAiSettings(db) {
  const rows = db.prepare("SELECT key, value FROM app_settings WHERE key LIKE 'ai_%'").all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  return obj;
}

export function createAppServer(db) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);
      const method = req.method || 'GET';

      // CORS headers for flexibility
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      // --- API ROUTES ---
      if (pathname === '/api/health' && method === 'GET') {
        const count = db.prepare('SELECT COUNT(*) AS cnt FROM recipes').get().cnt;
        return sendJson(res, 200, { ok: true, recipeCount: count });
      }

      if (pathname === '/api/catalog' && method === 'GET') {
        return sendJson(res, 200, { items: INGREDIENTS_CATALOG });
      }

      // Recipes list with filtering
      if (pathname === '/api/recipes' && method === 'GET') {
        let recipes = getAllRecipes(db);
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const cuisine = url.searchParams.get('cuisine') || '';
        const category = url.searchParams.get('category') || '';
        const spiciness = url.searchParams.get('spiciness') || '';
        const richness = url.searchParams.get('richness') || '';
        const mood = url.searchParams.get('mood') || '';
        const holiday = url.searchParams.get('holiday') || '';
        const maxTime = Number(url.searchParams.get('maxTime') || 0);
        const favoriteOnly = url.searchParams.get('favoriteOnly') === '1';

        if (cuisine && cuisine !== '全部') recipes = recipes.filter((r) => r.cuisine === cuisine);
        if (category && category !== '全部') recipes = recipes.filter((r) => r.category === category);
        if (spiciness && spiciness !== '全部') recipes = recipes.filter((r) => r.spiciness === spiciness);
        if (richness && richness !== '全部') recipes = recipes.filter((r) => r.richness === richness);
        if (mood) {
          const moods = mood.split(',').filter(Boolean);
          recipes = recipes.filter((r) => moods.every((m) => r.moodTags.includes(m)));
        }
        if (holiday) recipes = recipes.filter((r) => r.holidayTags.includes(holiday));
        if (maxTime > 0) recipes = recipes.filter((r) => r.cookTime <= maxTime);
        if (favoriteOnly) recipes = recipes.filter((r) => r.isFavorite);
        if (q) {
          recipes = recipes.filter((r) => {
            const haystack = [
              r.title,
              r.description,
              r.cuisine,
              r.category,
              ...r.moodTags,
              ...r.ingredients.map((i) => i.name),
              ...r.seasonings.map((s) => s.name),
            ]
              .join(' ')
              .toLowerCase();
            return haystack.includes(q);
          });
        }

        return sendJson(res, 200, { total: recipes.length, recipes });
      }

      // Create custom recipe
      if (pathname === '/api/recipes' && method === 'POST') {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        if (!title) return sendJson(res, 400, { error: '請輸入食譜名稱' });

        const id = `custom-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
        const normalizeItems = (arr, isSeasoning) =>
          (Array.isArray(arr) ? arr : [])
            .filter((x) => x && String(x.name || '').trim())
            .map((x) => {
              const catalogMatch = x.key ? CATALOG_MAP.get(x.key) : INGREDIENTS_CATALOG.find((c) => c.name === x.name);
              const safeKey = catalogMatch?.key || `custom_${String(x.name).trim().replace(/\s+/g, '_')}`;
              return {
                key: safeKey,
                name: String(x.name).trim(),
                emoji: x.emoji || catalogMatch?.emoji || (isSeasoning ? '🧂' : '🥘'),
                category: isSeasoning ? '常備調味料' : (x.category || catalogMatch?.category || '蔬菜菇類'),
                amount: Number(x.amount) > 0 ? Number(x.amount) : 1,
                unit: String(x.unit || catalogMatch?.defaultUnit || '份').trim(),
              };
            });

        const ingredients = normalizeItems(body.ingredients, false);
        const seasonings = normalizeItems(body.seasonings, true);
        const steps = (Array.isArray(body.steps) ? body.steps : [])
          .filter((s) => s && String(s.text || '').trim())
          .map((s) => ({
            text: String(s.text).trim(),
            ...(Number(s.timerMinutes) > 0 ? { timerMinutes: Number(s.timerMinutes) } : {}),
          }));

        if (ingredients.length === 0) return sendJson(res, 400, { error: '請至少填寫一項主要食材' });
        if (steps.length === 0) return sendJson(res, 400, { error: '請至少填寫一個調理步驟' });

        db.prepare(`
          INSERT INTO recipes (
            id, title, cuisine, category, description, cook_time, difficulty,
            base_servings, spiciness, richness, mood_tags_json, holiday_tags_json,
            ingredients_json, seasonings_json, steps_json, image_url, is_custom
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `).run(
          id,
          title,
          body.cuisine || '台式',
          body.category || '家常主菜',
          String(body.description || '自家廚房珍藏的私房好味道。').trim(),
          Math.max(1, Number(body.cookTime) || 20),
          body.difficulty || '簡單',
          Math.max(1, Number(body.baseServings) || 2),
          body.spiciness || '不辣',
          body.richness || '適中',
          JSON.stringify(Array.isArray(body.moodTags) ? body.moodTags : ['懷舊古早味']),
          JSON.stringify(Array.isArray(body.holidayTags) ? body.holidayTags : []),
          JSON.stringify(ingredients),
          JSON.stringify(seasonings),
          JSON.stringify(steps),
          body.imageUrl || ''
        );

        const created = hydrateRecipe(db.prepare('SELECT * FROM recipes WHERE id = ?').get(id));
        return sendJson(res, 201, { recipe: created });
      }

      // Single recipe image update (upload or reset to default Showa card / original photo)
      const recipeImgMatch = pathname.match(/^\/api\/recipes\/([^/]+)\/image$/);
      if (recipeImgMatch && method === 'PUT') {
        const recipeId = recipeImgMatch[1];
        const exists = db.prepare('SELECT id FROM recipes WHERE id = ?').get(recipeId);
        if (!exists) return sendJson(res, 404, { error: '找不到此食譜' });
        const body = await readJsonBody(req);
        const imageUrl = String(body.imageUrl ?? '').trim();
        db.prepare('UPDATE recipes SET image_url = ? WHERE id = ?').run(imageUrl, recipeId);
        const updated = hydrateRecipe(
          db.prepare('SELECT * FROM recipes WHERE id = ?').get(recipeId),
          db.prepare('SELECT * FROM favorites_notes WHERE recipe_id = ?').get(recipeId)
        );
        return sendJson(res, 200, { recipe: updated });
      }

      // Single recipe GET / DELETE / favorite-note
      const recipeFavMatch = pathname.match(/^\/api\/recipes\/([^/]+)\/favorite-note$/);
      if (recipeFavMatch && method === 'PUT') {
        const recipeId = recipeFavMatch[1];
        const exists = db.prepare('SELECT id FROM recipes WHERE id = ?').get(recipeId);
        if (!exists) return sendJson(res, 404, { error: '找不到此食譜' });
        const body = await readJsonBody(req);
        const cur = db.prepare('SELECT * FROM favorites_notes WHERE recipe_id = ?').get(recipeId);
        const isFav = body.isFavorite !== undefined ? (body.isFavorite ? 1 : 0) : (cur?.is_favorite || 0);
        const note = body.note !== undefined ? String(body.note) : (cur?.note || '');
        db.prepare(`
          INSERT INTO favorites_notes (recipe_id, is_favorite, note, updated_at)
          VALUES (?, ?, ?, datetime('now'))
          ON CONFLICT(recipe_id) DO UPDATE SET
            is_favorite = excluded.is_favorite,
            note = excluded.note,
            updated_at = datetime('now')
        `).run(recipeId, isFav, note);
        return sendJson(res, 200, { recipeId, isFavorite: Boolean(isFav), note });
      }

      const recipeIdMatch = pathname.match(/^\/api\/recipes\/([^/]+)$/);
      if (recipeIdMatch) {
        const recipeId = recipeIdMatch[1];
        if (method === 'GET') {
          const row = db.prepare('SELECT * FROM recipes WHERE id = ?').get(recipeId);
          if (!row) return sendJson(res, 404, { error: '找不到此食譜' });
          const fav = db.prepare('SELECT * FROM favorites_notes WHERE recipe_id = ?').get(recipeId);
          return sendJson(res, 200, { recipe: hydrateRecipe(row, fav) });
        }
        if (method === 'DELETE') {
          const row = db.prepare('SELECT is_custom FROM recipes WHERE id = ?').get(recipeId);
          if (!row) return sendJson(res, 404, { error: '找不到此食譜' });
          if (!row.is_custom) return sendJson(res, 403, { error: '內建 100 道經典食譜無法刪除' });
          db.prepare('DELETE FROM recipes WHERE id = ?').run(recipeId);
          return sendJson(res, 200, { deleted: true, id: recipeId });
        }
      }

      // Custom recipe image upload (base64 dataUrl)
      if (pathname === '/api/upload' && method === 'POST') {
        const body = await readJsonBody(req, 6 * 1024 * 1024);
        const dataUrl = String(body.dataUrl || '');
        const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/);
        if (!match) return sendJson(res, 400, { error: '僅支援 PNG / JPG / WEBP 圖片格式' });
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length > 5 * 1024 * 1024) return sendJson(res, 400, { error: '圖片檔案請小於 5MB' });
        const fileName = `dish-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buf);
        return sendJson(res, 201, { url: `/uploads/${fileName}` });
      }

      // Pantry routes
      if (pathname === '/api/pantry' && method === 'GET') {
        const items = db
          .prepare('SELECT * FROM pantry_items ORDER BY is_seasoning ASC, category ASC, name ASC')
          .all()
          .map((r) => ({
            key: r.ingredient_key,
            name: r.name,
            emoji: r.emoji,
            category: r.category,
            defaultUnit: r.default_unit,
            isSeasoning: Boolean(r.is_seasoning),
            hasItem: Boolean(r.has_item),
            partialAmount: r.partial_amount,
          }));
        return sendJson(res, 200, { items });
      }

      if (pathname === '/api/pantry/bulk' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.clearAll) {
          db.prepare("UPDATE pantry_items SET has_item = 0, partial_amount = NULL, updated_at = datetime('now') WHERE is_seasoning = 0").run();
        } else if (Array.isArray(body.keys)) {
          const val = body.hasItem ? 1 : 0;
          const stmt = db.prepare("UPDATE pantry_items SET has_item = ?, partial_amount = NULL, updated_at = datetime('now') WHERE ingredient_key = ?");
          for (const k of body.keys) stmt.run(val, k);
        }
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/pantry/recommendations' && method === 'GET') {
        const allRecipes = getAllRecipes(db);
        const pantryRows = db.prepare('SELECT * FROM pantry_items').all();
        const recommendations = recommendRecipesByPantry(allRecipes, pantryRows);
        return sendJson(res, 200, { recommendations });
      }

      const pantryKeyMatch = pathname.match(/^\/api\/pantry\/([^/]+)$/);
      if (pantryKeyMatch && method === 'PUT') {
        const key = pantryKeyMatch[1];
        const body = await readJsonBody(req);
        const existing = db.prepare('SELECT * FROM pantry_items WHERE ingredient_key = ?').get(key);
        if (!existing) {
          // Allow tracking a custom recipe ingredient in pantry too
          const name = String(body.name || key);
          const emoji = String(body.emoji || '🥬');
          const cat = String(body.category || '蔬菜菇類');
          const unit = String(body.unit || '份');
          db.prepare(`
            INSERT INTO pantry_items (ingredient_key, name, emoji, category, default_unit, is_seasoning, has_item, partial_amount)
            VALUES (?, ?, ?, ?, ?, 0, ?, ?)
          `).run(key, name, emoji, cat, unit, body.hasItem ? 1 : 0, body.partialAmount ?? null);
        } else {
          const hasItem = body.hasItem !== undefined ? (body.hasItem ? 1 : 0) : existing.has_item;
          const partialAmount =
            body.partialAmount === undefined
              ? (hasItem ? existing.partial_amount : null)
              : (body.partialAmount === null || body.partialAmount === '' ? null : Number(body.partialAmount));
          db.prepare(`
            UPDATE pantry_items
            SET has_item = ?, partial_amount = ?, updated_at = datetime('now')
            WHERE ingredient_key = ?
          `).run(hasItem, partialAmount, key);
        }
        return sendJson(res, 200, { ok: true, key });
      }

      // Holidays route
      if (pathname === '/api/holidays' && method === 'GET') {
        const requested = url.searchParams.get('holiday') || null;
        const allRecipes = getAllRecipes(db);
        const data = getHolidayRecommendations(allRecipes, requested, new Date());
        return sendJson(res, 200, data);
      }

      // Menu & Weekly Planner routes
      if (pathname === '/api/menu' && method === 'GET') {
        const rows = db.prepare('SELECT * FROM menu_items ORDER BY id DESC').all();
        const allRecipes = getAllRecipes(db);
        const recipeMap = new Map(allRecipes.map((r) => [r.id, r]));
        const items = rows
          .map((m) => ({
            id: m.id,
            recipeId: m.recipe_id,
            servings: m.servings,
            dayOfWeek: m.day_of_week,
            mealSlot: m.meal_slot,
            recipe: recipeMap.get(m.recipe_id) || null,
          }))
          .filter((x) => x.recipe);
        return sendJson(res, 200, { items });
      }

      if (pathname === '/api/menu' && method === 'POST') {
        const body = await readJsonBody(req);
        const recipeRow = db.prepare('SELECT * FROM recipes WHERE id = ?').get(body.recipeId);
        if (!recipeRow) return sendJson(res, 404, { error: '找不到該食譜' });
        const servings = Math.max(1, Math.min(20, Number(body.servings) || recipeRow.base_servings || 2));
        const dayOfWeek = body.dayOfWeek || 'unassigned';
        const mealSlot = body.mealSlot || 'any';

        // If same recipe already in same slot, increment servings or update cleanly
        const existing = db
          .prepare('SELECT * FROM menu_items WHERE recipe_id = ? AND day_of_week = ? AND meal_slot = ?')
          .get(body.recipeId, dayOfWeek, mealSlot);
        if (existing) {
          const nextServings = body.servings ? servings : existing.servings + (recipeRow.base_servings || 2);
          db.prepare('UPDATE menu_items SET servings = ? WHERE id = ?').run(nextServings, existing.id);
          return sendJson(res, 200, { id: existing.id, servings: nextServings, updated: true });
        }

        const result = db
          .prepare('INSERT INTO menu_items (recipe_id, servings, day_of_week, meal_slot) VALUES (?, ?, ?, ?)')
          .run(body.recipeId, servings, dayOfWeek, mealSlot);
        return sendJson(res, 201, { id: Number(result.lastInsertRowid), servings });
      }

      if (pathname === '/api/menu' && method === 'DELETE') {
        db.prepare('DELETE FROM menu_items').run();
        db.prepare('DELETE FROM shopping_checks').run();
        return sendJson(res, 200, { cleared: true });
      }

      const menuIdMatch = pathname.match(/^\/api\/menu\/(\d+)$/);
      if (menuIdMatch) {
        const id = Number(menuIdMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const cur = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
          if (!cur) return sendJson(res, 404, { error: '找不到菜單項目' });
          const servings = body.servings !== undefined ? Math.max(1, Math.min(20, Number(body.servings))) : cur.servings;
          const dayOfWeek = body.dayOfWeek !== undefined ? String(body.dayOfWeek) : cur.day_of_week;
          const mealSlot = body.mealSlot !== undefined ? String(body.mealSlot) : cur.meal_slot;
          db.prepare('UPDATE menu_items SET servings = ?, day_of_week = ?, meal_slot = ? WHERE id = ?').run(
            servings,
            dayOfWeek,
            mealSlot,
            id
          );
          return sendJson(res, 200, { id, servings, dayOfWeek, mealSlot });
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
          return sendJson(res, 200, { deleted: true, id });
        }
      }

      // Shopping list auto-calculation
      if (pathname === '/api/shopping-list' && method === 'GET') {
        const menuRows = db.prepare('SELECT * FROM menu_items').all();
        const allRecipes = getAllRecipes(db);
        const recipeMap = new Map(allRecipes.map((r) => [r.id, r]));
        const pantryRows = db.prepare('SELECT * FROM pantry_items').all();
        const checkRows = db.prepare('SELECT * FROM shopping_checks').all();
        const result = buildShoppingList(menuRows, recipeMap, pantryRows, checkRows);
        return sendJson(res, 200, result);
      }

      const checkKeyMatch = pathname.match(/^\/api\/shopping-list\/check\/([^/]+)$/);
      if (checkKeyMatch && method === 'PUT') {
        const key = checkKeyMatch[1];
        const body = await readJsonBody(req);
        const checked = body.checked ? 1 : 0;
        db.prepare(`
          INSERT INTO shopping_checks (ingredient_key, checked, updated_at)
          VALUES (?, ?, datetime('now'))
          ON CONFLICT(ingredient_key) DO UPDATE SET checked = excluded.checked, updated_at = datetime('now')
        `).run(key, checked);
        return sendJson(res, 200, { key, checked: Boolean(checked) });
      }

      // AI Chat & Settings
      if (pathname === '/api/ai-chat' && method === 'POST') {
        const body = await readJsonBody(req);
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const allRecipes = getAllRecipes(db);
        const pantryRows = db.prepare('SELECT * FROM pantry_items').all();
        const settings = getAiSettings(db);
        const result = await handleAiChat({ messages, allRecipes, pantryRows, settings });
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/settings/ai' && method === 'GET') {
        const s = getAiSettings(db);
        return sendJson(res, 200, {
          provider: s.ai_provider || 'builtin',
          model: s.ai_model || '',
          hasApiKey: Boolean(s.ai_api_key),
        });
      }

      if (pathname === '/api/settings/ai' && method === 'PUT') {
        const body = await readJsonBody(req);
        const upsert = db.prepare(`
          INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
        `);
        if (body.provider !== undefined) upsert.run('ai_provider', String(body.provider));
        if (body.model !== undefined) upsert.run('ai_model', String(body.model));
        if (body.clearKey) {
          db.prepare("DELETE FROM app_settings WHERE key = 'ai_api_key'").run();
        } else if (body.apiKey && String(body.apiKey).trim()) {
          upsert.run('ai_api_key', String(body.apiKey).trim());
        }
        const s = getAiSettings(db);
        return sendJson(res, 200, {
          provider: s.ai_provider || 'builtin',
          model: s.ai_model || '',
          hasApiKey: Boolean(s.ai_api_key),
        });
      }

      // --- STATIC ASSETS & UPLOADS ---
      if (pathname.startsWith('/uploads/')) {
        const rel = pathname.slice('/uploads/'.length);
        if (serveStaticFile(res, UPLOADS_DIR, rel)) return;
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      if (method === 'GET') {
        const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
        if (serveStaticFile(res, PUBLIC_DIR, rel)) return;
        // SPA fallback
        if (!pathname.startsWith('/api/') && serveStaticFile(res, PUBLIC_DIR, 'index.html')) return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const status = err.status || 500;
      console.error('Server error:', err);
      sendJson(res, status, { error: err.message || '伺服器發生錯誤' });
    }
  });
}

// Direct startup when executed as main entry
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT || 3001);
  const db = createDatabase();
  const server = createAppServer(db);
  server.listen(PORT, '0.0.0.0', () => {
    const count = db.prepare('SELECT COUNT(*) AS cnt FROM recipes').get().cnt;
    console.log(`昭和の台所全端伺服器已啟動：http://localhost:${PORT}（共載入 ${count} 道食譜）`);
  });
}
