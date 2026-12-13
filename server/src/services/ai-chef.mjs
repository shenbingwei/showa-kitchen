// 雙模式昭和廚房 AI 問答引導引擎：
// 1. 內建免 API Key 多輪自然語言引導引擎（累積上下文意圖、追問或即時推薦 100 道食譜）
// 2. 選填外部 Gemini / OpenAI API Key 升級模式（失敗時優雅降級回內建引擎）

import { INGREDIENTS_CATALOG } from '../data/ingredients-catalog.mjs';

const CUISINE_KEYWORDS = [
  { value: '台式', words: ['台式', '台灣', '古早味', '滷', '台菜', '熱炒'] },
  { value: '日式', words: ['日式', '日本', '昭和', '和風', '洋食', '丼', '味噌', '咖哩'] },
  { value: '韓式', words: ['韓式', '韓國', '泡菜', '部隊', '年糕', '拌飯', '大醬'] },
  { value: '泰式', words: ['泰式', '泰國', '南洋', '打拋', '酸辣', '冬蔭', '椰奶', '檸檬'] },
];

const MOOD_KEYWORDS = [
  { value: '下班快手', words: ['快手', '下班', '很累', '簡單', '懶人', '迅速', '趕時間', '15分鐘', '20分鐘'] },
  { value: '暖胃湯品', words: ['喝湯', '湯', '暖胃', '好冷', '寒流', '暖身', '鍋', '熱呼呼'] },
  { value: '清爽無負擔', words: ['清淡', '清爽', '減脂', '無負擔', '消暑', '涼拌', '不油膩', '健康', '蔬食'] },
  { value: '開胃下飯', words: ['下飯', '開胃', '配飯', '很餓', '重口味', '香濃'] },
  { value: '微辣過癮', words: ['微辣', '想吃辣', '辣一點', '開胃辣', '過癮', '嗜辣'] },
  { value: '懷舊古早味', words: ['懷舊', '古早味', '媽媽味', '經典', '昭和'] },
  { value: '聚餐宴客', words: ['聚餐', '宴客', '朋友', '派對', '大家', '圍爐', '年菜', '過年', '節日'] },
  { value: '一個人吃', words: ['一個人', '獨食', '自己吃', '單人'] },
];

function extractPreferencesFromHistory(messages) {
  const userTexts = messages
    .filter((m) => m.role === 'user')
    .map((m) => String(m.content || ''));
  const combined = userTexts.join(' ');
  const latest = userTexts[userTexts.length - 1] || '';

  const prefs = {
    cuisines: [],
    noSpicy: false,
    wantSpicy: false,
    light: false,
    rich: false,
    maxTime: null,
    moods: [],
    categories: [],
    ingredients: [],
    usePantry: false,
    isReset: /重來|重新開始|換一批|都不想/.test(latest),
  };

  for (const c of CUISINE_KEYWORDS) {
    if (c.words.some((w) => combined.includes(w))) {
      prefs.cuisines.push(c.value);
    }
  }

  if (/不辣|不要辣|別辣|完全不辣|給小孩/.test(combined)) {
    prefs.noSpicy = true;
  } else if (/想吃辣|愛吃辣|微辣|中辣|重辣|辣一點|酸辣/.test(combined)) {
    prefs.wantSpicy = true;
  }

  if (/清淡|清爽|不要太油|少油|無負擔|減脂|涼拌/.test(combined)) {
    prefs.light = true;
  }
  if (/濃郁|下飯|重口味|香濃|配白飯/.test(combined)) {
    prefs.rich = true;
  }

  if (/15\s*分|十分鐘|10\s*分|超快|免開火/.test(combined)) {
    prefs.maxTime = 18;
  } else if (/快手|下班|很累|簡單|20\s*分|30\s*分|不想煮太久/.test(combined)) {
    prefs.maxTime = 25;
  }

  if (/湯|暖胃|冷/.test(combined)) prefs.categories.push('暖胃湯品', '鍋物圍爐');
  if (/飯|麵|丼|炒飯|烏龍|義大利麵|河粉/.test(combined)) prefs.categories.push('飯麵主食');
  if (/涼拌|沙拉|小菜|配菜/.test(combined)) prefs.categories.push('配菜涼拌');
  if (/點心|甜點|布丁|湯圓/.test(combined)) prefs.categories.push('年節點心');

  for (const m of MOOD_KEYWORDS) {
    if (m.words.some((w) => combined.includes(w))) {
      prefs.moods.push(m.value);
    }
  }

  if (/冰箱|現有食材|手邊|清冰箱/.test(combined)) {
    prefs.usePantry = true;
  }

  // Detect mentioned ingredients from catalog
  for (const item of INGREDIENTS_CATALOG) {
    if (item.isSeasoning) continue;
    const parts = item.name.split('／');
    const aliases = [...parts];
    if (item.key === 'chicken_thigh' || item.key === 'chicken_bone_in') aliases.push('雞肉', '雞腿');
    if (item.key === 'pork_belly' || item.key === 'pork_slices') aliases.push('豬肉', '五花');
    if (item.key === 'beef_slices' || item.key === 'beef_chuck') aliases.push('牛肉');
    if (item.key === 'egg') aliases.push('蛋');
    if (item.key === 'tofu') aliases.push('豆腐');
    if (item.key === 'shrimp') aliases.push('蝦');
    if (item.key === 'salmon' || item.key === 'sea_bass') aliases.push('魚');
    if (item.key === 'noodles' || item.key === 'udon' || item.key === 'spaghetti') aliases.push('麵');

    if (aliases.some((a) => a.length >= 1 && combined.includes(a))) {
      prefs.ingredients.push({ key: item.key, name: item.name, emoji: item.emoji });
    }
  }

  return prefs;
}

function runBuiltInAiChef(messages, allRecipes, pantryKeys) {
  const prefs = extractPreferencesFromHistory(messages);
  const userTurnCount = messages.filter((m) => m.role === 'user').length;

  // Score all 100 recipes based on accumulated preferences
  let candidates = allRecipes.map((r) => {
    let score = 0;
    const reasons = [];

    if (prefs.cuisines.length > 0) {
      if (prefs.cuisines.includes(r.cuisine)) {
        score += 35;
        reasons.push(`符合想吃的${r.cuisine}風味`);
      } else {
        score -= 20;
      }
    }

    if (prefs.noSpicy) {
      if (r.spiciness === '不辣') {
        score += 25;
        reasons.push('溫和不辣');
      } else {
        score -= 60; // hard penalty
      }
    } else if (prefs.wantSpicy) {
      if (r.spiciness !== '不辣') {
        score += 22;
        reasons.push(`${r.spiciness}過癮`);
      } else {
        score -= 10;
      }
    }

    if (prefs.light) {
      if (r.richness === '清淡') {
        score += 22;
        reasons.push('口感清淡無負擔');
      } else if (r.richness === '濃郁下飯') {
        score -= 15;
      }
    }

    if (prefs.rich && r.richness === '濃郁下飯') {
      score += 18;
      reasons.push('香濃超下飯');
    }

    if (prefs.maxTime !== null) {
      if (r.cookTime <= prefs.maxTime) {
        score += 20;
        reasons.push(`${r.cookTime} 分鐘快手完成`);
      } else {
        score -= 18;
      }
    }

    if (prefs.categories.length > 0 && prefs.categories.includes(r.category)) {
      score += 18;
    } else if (!prefs.categories.includes('年節點心') && r.category === '年節點心') {
      score -= 8;
    }

    for (const mood of prefs.moods) {
      if (r.moodTags.includes(mood)) {
        score += 12;
      }
    }

    if (prefs.ingredients.length > 0) {
      const ingKeys = new Set(r.ingredients.map((i) => i.key));
      const hits = prefs.ingredients.filter((p) => ingKeys.has(p.key));
      if (hits.length > 0) {
        score += hits.length * 26;
        reasons.push(`正好用到${hits.map((h) => h.emoji + h.name).slice(0, 2).join('、')}`);
      }
    }

    if (prefs.usePantry && pantryKeys.size > 0) {
      const hitCount = r.ingredients.filter((i) => pantryKeys.has(i.key)).length;
      const ratio = r.ingredients.length ? hitCount / r.ingredients.length : 0;
      score += Math.round(ratio * 32);
      if (ratio >= 0.5) {
        reasons.push(`冰箱現有食材符合 ${Math.round(ratio * 100)}%`);
      }
    }

    // Add gentle deterministic variety if score ties
    const seedOffset = (r.id.charCodeAt(3) + userTurnCount * 7) % 5;
    return { recipe: r, score: score + seedOffset * 0.1, reasons };
  });

  candidates.sort((a, b) => b.score - a.score);
  const topRecommendations = candidates.slice(0, 4).map((c) => ({
    id: c.recipe.id,
    title: c.recipe.title,
    cuisine: c.recipe.cuisine,
    category: c.recipe.category,
    cookTime: c.recipe.cookTime,
    spiciness: c.recipe.spiciness,
    richness: c.recipe.richness,
    imageUrl: c.recipe.imageUrl,
    ingredients: (c.recipe.ingredients || []).slice(0, 4),
    reason: c.reasons.slice(0, 2).join('・') || `${c.recipe.cuisine}${c.recipe.category}・${c.recipe.cookTime} 分鐘`,
  }));

  // Build conversational reply & smart next follow-up chips
  const summaryTags = [];
  if (prefs.cuisines.length) summaryTags.push(prefs.cuisines.join('／'));
  if (prefs.noSpicy) summaryTags.push('不辣');
  else if (prefs.wantSpicy) summaryTags.push('帶點辣味');
  if (prefs.light) summaryTags.push('清淡清爽');
  if (prefs.rich) summaryTags.push('濃郁下飯');
  if (prefs.maxTime) summaryTags.push(`${prefs.maxTime} 分鐘內快手`);
  if (prefs.usePantry) summaryTags.push('優先用冰箱現有食材');
  if (prefs.ingredients.length) {
    summaryTags.push(`想用 ${prefs.ingredients.slice(0, 3).map((i) => i.name).join('、')}`);
  }

  let reply = '';
  let quickReplies = [];

  if (summaryTags.length === 0) {
    reply =
      '歡迎來到昭和の台所！今天想煮什麼樣的料理呢？可以先告訴我您的**心情、想吃的菜系（台／日／韓／泰）、辣不辣、或是冰箱剩了什麼食材**，我馬上從 100 道食譜幫您細細挑選。';
    quickReplies = [
      '今天下班很累，想吃 20 分鐘不辣快手菜',
      '想吃泰式但不辣、清爽一點的料理',
      '天冷想喝暖胃湯品或鍋物',
      '優先推薦能用我冰箱現有食材煮的菜',
    ];
  } else if (summaryTags.length === 1 && userTurnCount === 1) {
    reply = `收到！先鎖定「**${summaryTags.join('、')}**」的方向，為您先挑出 4 道人氣候選～\n如果想再精準一點，您今天偏愛**清淡還是下飯**、**有沒有想避開辣味**，或是希望 **20 分鐘內快速上桌**呢？`;
    quickReplies = [
      '要完全不辣、清淡一點',
      '想要重口味開胃下飯',
      '20 分鐘內快手完成',
      '搭配我冰箱現有食材一起篩選',
    ];
  } else {
    reply = `太好了！綜合您的條件（**${summaryTags.join(' ＋ ')}**），昭和廚房為您精選出這幾道最對味的料理：\n點擊下方食譜卡片即可直接查看份量與步驟，或一鍵加入今日菜單喔！`;
    quickReplies = [
      '想再清淡一點、少油無負擔',
      '換成暖胃熱湯看看',
      '加入冰箱現有食材條件一起挑',
      '換個菜系試試看（例如日式或台式）',
    ];
  }

  return {
    mode: 'builtin',
    reply,
    extractedFilters: summaryTags,
    recommendations: topRecommendations,
    quickReplies,
  };
}

async function tryExternalLlm(settings, messages, allRecipes, pantryKeys) {
  const provider = settings.ai_provider;
  const apiKey = settings.ai_api_key;
  if (!provider || !apiKey || provider === 'builtin') return null;

  // Compact catalog summary for grounded LLM recommendations
  const recipeIndexText = allRecipes
    .map((r) => `${r.id}|${r.title}|${r.cuisine}|${r.category}|${r.cookTime}分|${r.spiciness}|${r.richness}|${r.ingredients.map((i) => i.name).join(',')}`)
    .join('\n');

  const pantryNames = INGREDIENTS_CATALOG.filter((i) => pantryKeys.has(i.key))
    .map((i) => i.name)
    .join('、');

  const systemPrompt = `你是「昭和の台所」溫暖親切的家庭料理引導員。請用繁體中文簡潔回覆使用者，並從以下食譜清單中挑出最適合的 3 到 4 道食譜 ID。
使用者目前冰箱現有食材：${pantryNames || '尚未勾選'}
請只回傳合法 JSON 格式：{"reply":"溫暖簡潔的對話回覆","recommendedIds":["tw-01","jp-02"],"quickReplies":["追問選項1","追問選項2","追問選項3"]}

食譜總表：
${recipeIndexText}`;

  try {
    let rawJsonText = '';
    if (provider === 'gemini') {
      const model = settings.ai_model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '') }],
      }));
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (provider === 'openai') {
      const model = settings.ai_model || 'gpt-4o-mini';
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            ...messages.map((m) => ({ role: m.role, content: String(m.content || '') })),
          ],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = await res.json();
      rawJsonText = data?.choices?.[0]?.message?.content || '';
    }

    const parsed = JSON.parse(rawJsonText);
    const recipeMap = new Map(allRecipes.map((r) => [r.id, r]));
    const recs = (parsed.recommendedIds || [])
      .map((id) => recipeMap.get(id))
      .filter(Boolean)
      .slice(0, 4)
      .map((r) => ({
        id: r.id,
        title: r.title,
        cuisine: r.cuisine,
        cookTime: r.cookTime,
        spiciness: r.spiciness,
        richness: r.richness,
        imageUrl: r.imageUrl,
        reason: `${r.cuisine}${r.category}・${r.cookTime} 分鐘・${r.spiciness}`,
      }));

    if (parsed.reply) {
      return {
        mode: provider,
        reply: parsed.reply,
        extractedFilters: [`已透過 ${provider.toUpperCase()} 模型智慧推薦`],
        recommendations: recs,
        quickReplies: Array.isArray(parsed.quickReplies) ? parsed.quickReplies.slice(0, 4) : [],
      };
    }
  } catch (err) {
    console.warn('External LLM fallback to built-in engine:', err.message);
  }
  return null;
}

export async function handleAiChat({ messages, allRecipes, pantryRows, settings }) {
  const pantryKeys = new Set(pantryRows.filter((p) => p.has_item === 1).map((p) => p.ingredient_key));
  const external = await tryExternalLlm(settings, messages, allRecipes, pantryKeys);
  if (external) return external;
  return runBuiltInAiChef(messages, allRecipes, pantryKeys);
}
