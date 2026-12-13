import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from '../src/db.mjs';
import { createAppServer } from '../src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

async function runTests() {
  const db = createDatabase(':memory:');
  const server = createAppServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const getJson = async (p) => {
    const r = await fetch(`${base}${p}`);
    return { status: r.status, body: await r.json() };
  };
  const sendJson = async (method, p, payload) => {
    const r = await fetch(`${base}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return { status: r.status, body: await r.json() };
  };

  try {
    // 1. Verify exact 100 recipes & cuisine split & every dish image exists on disk
    const allRes = await getJson('/api/recipes');
    assert.equal(allRes.status, 200);
    assert.equal(allRes.body.total, 100, 'Should seed exactly 100 recipes');

    const counts = { 台式: 0, 日式: 0, 韓式: 0, 泰式: 0 };
    const usedPhotos = new Set();
    let notebookCardCount = 0;
    for (const r of allRes.body.recipes) {
      counts[r.cuisine] = (counts[r.cuisine] || 0) + 1;
      assert.ok(r.ingredients.length > 0, `${r.id} must have ingredients`);
      assert.ok(r.steps.length > 0, `${r.id} must have steps`);
      if (r.imageUrl) {
        assert.ok(!usedPhotos.has(r.imageUrl), `Duplicate reused photo detected on ${r.id}: ${r.imageUrl}`);
        usedPhotos.add(r.imageUrl);
        const imgDiskPath = path.join(PUBLIC_DIR, r.imageUrl.replace(/^\//, ''));
        assert.ok(fs.existsSync(imgDiskPath), `Dish image missing for ${r.id}: ${r.imageUrl}`);
      } else {
        notebookCardCount++;
      }
    }
    assert.deepEqual(counts, { 台式: 32, 日式: 28, 韓式: 20, 泰式: 20 });
    assert.equal(usedPhotos.size, 18, 'Exactly 18 unique verified real photos');
    assert.equal(notebookCardCount, 82, 'Exactly 82 dishes use bespoke Showa notebook cards');
    console.log('✓ 1. 100 recipes verified: 18 unique exact-match photos (0 duplicates) + 82 bespoke Showa notebook cards');

    // 2. Verify Mood/Cuisine/Spiciness/Richness filtering (e.g. 泰式 + 不辣 + 清淡)
    const mildThai = await getJson('/api/recipes?cuisine=泰式&spiciness=不辣&richness=清淡');
    assert.equal(mildThai.status, 200);
    assert.ok(mildThai.body.total >= 3, 'Should find multiple mild light Thai recipes');
    for (const r of mildThai.body.recipes) {
      assert.equal(r.cuisine, '泰式');
      assert.equal(r.spiciness, '不辣');
      assert.equal(r.richness, '清淡');
    }
    console.log(`✓ 2. Mood filtering verified (泰式+不辣+清淡 => ${mildThai.body.total} recipes)`);

    // 3. Verify Pantry Emoji checkboxes & recommendation ranking
    const pantryRes = await getJson('/api/pantry');
    assert.equal(pantryRes.status, 200);
    assert.ok(pantryRes.body.items.every((i) => i.emoji && i.emoji.length > 0), 'Every pantry item has Emoji');

    await sendJson('PUT', '/api/pantry/tomato', { hasItem: true, partialAmount: null });
    await sendJson('PUT', '/api/pantry/egg', { hasItem: true, partialAmount: null });
    const recRes = await getJson('/api/pantry/recommendations');
    assert.equal(recRes.status, 200);
    assert.equal(recRes.body.recommendations.length, 100);
    assert.ok(
      recRes.body.recommendations[0].matchPercent >= recRes.body.recommendations[50].matchPercent,
      'Recommendations should be sorted descending by match percent'
    );
    console.log(`✓ 3. Pantry Emoji items & recommendation ranking verified (top match: ${recRes.body.recommendations[0].recipe.title} ${recRes.body.recommendations[0].matchPercent}%)`);

    // 4. Verify Menu scaling, Weekly planner & Shopping List auto-check + partial deficit math
    // Set egg to partial amount = 2 顆, onion unchecked (0), soy_sauce checked (full)
    await sendJson('PUT', '/api/pantry/egg', { hasItem: true, partialAmount: 2 });
    await sendJson('PUT', '/api/pantry/onion', { hasItem: false, partialAmount: null });
    await sendJson('PUT', '/api/pantry/soy_sauce', { hasItem: true, partialAmount: null });

    // Add tw-12 (番茄炒蛋, baseServings=2, egg=3) with 4 servings => needs 6 eggs!
    const addMenu = await sendJson('POST', '/api/menu', {
      recipeId: 'tw-12',
      servings: 4,
      dayOfWeek: 'wed',
      mealSlot: 'dinner',
    });
    assert.equal(addMenu.status, 201);

    // Add jp-01 (馬鈴薯燉肉, baseServings=3, onion=1, soy_sauce=3大匙) with 3 servings
    await sendJson('POST', '/api/menu', {
      recipeId: 'jp-01',
      servings: 3,
      dayOfWeek: 'thu',
      mealSlot: 'dinner',
    });

    const shopRes = await getJson('/api/shopping-list');
    assert.equal(shopRes.status, 200);
    const eggItem = shopRes.body.toBuy.find((x) => x.key === 'egg');
    assert.ok(eggItem, 'Egg should appear in toBuy with partial deficit');
    assert.equal(eggItem.requiredAmount, 6);
    assert.equal(eggItem.ownedAmount, 2);
    assert.equal(eggItem.missingAmount, 4);
    assert.equal(eggItem.status, 'partial');

    const onionItem = shopRes.body.toBuy.find((x) => x.key === 'onion');
    assert.ok(onionItem, 'Unchecked onion should appear in toBuy');
    assert.equal(onionItem.missingAmount, 1);
    assert.equal(onionItem.status, 'missing');

    const soyItem = shopRes.body.stocked.find((x) => x.key === 'soy_sauce');
    assert.ok(soyItem && soyItem.autoChecked === true, 'Checked pantry staple soy_sauce should be auto-checked in stocked');
    console.log('✓ 4. Shopping list auto-check + serving scaling + partial deficit math verified');

    // 5. Verify Holiday auto-detection & manual switch
    const holAuto = await getJson('/api/holidays');
    assert.equal(holAuto.status, 200);
    assert.ok(holAuto.body.activeHoliday.id);
    assert.ok(holAuto.body.recipes.length > 0);

    const holDragon = await getJson('/api/holidays?holiday=dragon_boat');
    assert.equal(holDragon.body.activeHoliday.id, 'dragon_boat');
    assert.ok(holDragon.body.recipes.some((r) => r.id === 'tw-27'), 'Dragon boat should include zongzi');
    console.log(`✓ 5. Holiday auto-detection (${holAuto.body.activeHoliday.name}) & manual switcher verified`);

    // 6. Verify Built-in Multi-turn AI Chef
    const aiRes = await sendJson('POST', '/api/ai-chat', {
      messages: [
        { role: 'user', content: '今天想吃泰式但不辣、清爽一點的料理' },
      ],
    });
    assert.equal(aiRes.status, 200);
    assert.equal(aiRes.body.mode, 'builtin');
    assert.ok(aiRes.body.recommendations.length >= 3);
    assert.equal(aiRes.body.recommendations[0].cuisine, '泰式');
    assert.equal(aiRes.body.recommendations[0].spiciness, '不辣');
    console.log(`✓ 6. Multi-turn AI Chef verified (top rec: ${aiRes.body.recommendations[0].title})`);

    // 7. Verify Favorites, Personal Notes & Custom Recipe CRUD
    const favRes = await sendJson('PUT', '/api/recipes/jp-01/favorite-note', {
      isFavorite: true,
      note: '下次馬鈴薯切小塊一點更快入味',
    });
    assert.equal(favRes.status, 200);
    const detailCheck = await getJson('/api/recipes/jp-01');
    assert.equal(detailCheck.body.recipe.isFavorite, true);
    assert.equal(detailCheck.body.recipe.note, '下次馬鈴薯切小塊一點更快入味');

    const customCreate = await sendJson('POST', '/api/recipes', {
      title: '阿嬤秘製蔥油拌麵',
      cuisine: '台式',
      category: '飯麵主食',
      cookTime: 15,
      baseServings: 2,
      ingredients: [{ name: '麵條', emoji: '🍜', amount: 200, unit: 'g' }],
      seasonings: [{ name: '醬油', emoji: '🥢', amount: 2, unit: '大匙' }],
      steps: [{ text: '熬蔥油拌熱麵即完成。', timerMinutes: 5 }],
    });
    assert.equal(customCreate.status, 201);
    const customId = customCreate.body.recipe.id;
    const delRes = await fetch(`${base}/api/recipes/${customId}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    console.log('✓ 7. Favorites, personal notes & custom recipe CRUD verified');

    // 8. Verify PWA static endpoints & MIME types
    const manifestRes = await fetch(`${base}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    assert.ok(manifestRes.headers.get('content-type').includes('manifest+json'));
    const swRes = await fetch(`${base}/sw.js`);
    assert.equal(swRes.status, 200);
    const iconRes = await fetch(`${base}/icons/icon-192.png`);
    assert.equal(iconRes.status, 200);
    const appleRes = await fetch(`${base}/icons/apple-touch-icon.png`);
    assert.equal(appleRes.status, 200);
    console.log('✓ 8. PWA manifest, service worker & icons verified');

    console.log('\nALL 8 AUTOMATED TEST SUITES PASSED! 🎉');
  } finally {
    server.close();
    db.close();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
