// 台灣與亞洲常見年節與節氣自動偵測與手動切換服務（涵蓋 2025–2030 農曆／國曆對應）

export const HOLIDAYS_META = [
  {
    id: 'winter_solstice',
    name: '冬至暖冬',
    shortName: '冬至',
    emoji: '🍡',
    headline: '暖冬團圓・冬至湯圓與溫補鍋物',
    subtitle: '歲末寒意漸深，來一碗老薑湯圓、麻油雞或熱呼呼關東煮暖身心。',
    bannerImage: '/images/dishes/jp-hotpot.jpg',
  },
  {
    id: 'new_year',
    name: '跨年圍爐',
    shortName: '跨年',
    emoji: '🍲',
    headline: '跨年倒數・暖心壽喜燒與年越蕎麥麵',
    subtitle: '迎接嶄新一年，與親友圍坐享用日式壽喜燒、部隊鍋與年越蕎麥麵。',
    bannerImage: '/images/dishes/jp-hotpot.jpg',
  },
  {
    id: 'spring_festival',
    name: '農曆春節',
    shortName: '春節',
    emoji: '🏮',
    headline: '新春團圓・家常年菜與喜氣圍爐料理',
    subtitle: '佛跳牆、長年菜干貝雞湯、烏魚子炒飯與筑前煮，輕鬆端出澎湃年味。',
    bannerImage: '/images/dishes/tw-festive.jpg',
  },
  {
    id: 'lantern',
    name: '元宵佳節',
    shortName: '元宵',
    emoji: '🏮',
    headline: '花好月圓・薑汁甜湯圓與暖胃小點',
    subtitle: '正月十五賞燈吃湯圓，象徵新的一年圓圓滿滿、平安順心。',
    bannerImage: '/images/dishes/tw-festive.jpg',
  },
  {
    id: 'qingming',
    name: '清明踏青',
    shortName: '清明',
    emoji: '🌿',
    headline: '春日野餐・古早味潤餅捲與常備滷味',
    subtitle: '春暖花開掃墓踏青，準備潤餅、炒米粉與香氣四溢的家常滷味拼盤。',
    bannerImage: '/images/dishes/tw-home-dishes.jpg',
  },
  {
    id: 'dragon_boat',
    name: '端午仲夏',
    shortName: '端午',
    emoji: '🎋',
    headline: '端午粽香・仲夏開胃涼拌與消暑湯品',
    subtitle: '除了經典肉粽，更推薦清爽涼拌青木瓜、冬瓜蛤蜊湯與韓式冷麵消暑氣。',
    bannerImage: '/images/dishes/th-basil-rice.jpg',
  },
  {
    id: 'mid_autumn',
    name: '中秋賞月',
    shortName: '中秋',
    emoji: '🌕',
    headline: '月圓人團圓・台韓泰居家烤肉與秋日炊飯',
    subtitle: '不用起炭火也能在家享受台式蒜香烤肉串、韓式生菜包五花與泰式烤五花。',
    bannerImage: '/images/dishes/tw-stirfry.jpg',
  },
];

// 2025-2030 國曆對應日期 (YYYY-MM-DD)
const CALENDAR_DATES = [
  // 2025
  { id: 'new_year', date: '2025-01-01' },
  { id: 'spring_festival', date: '2025-01-29' },
  { id: 'lantern', date: '2025-02-12' },
  { id: 'qingming', date: '2025-04-04' },
  { id: 'dragon_boat', date: '2025-05-31' },
  { id: 'mid_autumn', date: '2025-10-06' },
  { id: 'winter_solstice', date: '2025-12-21' },
  // 2026
  { id: 'new_year', date: '2026-01-01' },
  { id: 'spring_festival', date: '2026-02-17' },
  { id: 'lantern', date: '2026-03-03' },
  { id: 'qingming', date: '2026-04-05' },
  { id: 'dragon_boat', date: '2026-06-19' },
  { id: 'mid_autumn', date: '2026-09-25' },
  { id: 'winter_solstice', date: '2026-12-22' },
  // 2027
  { id: 'new_year', date: '2027-01-01' },
  { id: 'spring_festival', date: '2027-02-06' },
  { id: 'lantern', date: '2027-02-20' },
  { id: 'qingming', date: '2027-04-05' },
  { id: 'dragon_boat', date: '2027-06-09' },
  { id: 'mid_autumn', date: '2027-09-15' },
  { id: 'winter_solstice', date: '2027-12-22' },
  // 2028
  { id: 'new_year', date: '2028-01-01' },
  { id: 'spring_festival', date: '2028-01-26' },
  { id: 'lantern', date: '2028-02-09' },
  { id: 'qingming', date: '2028-04-04' },
  { id: 'dragon_boat', date: '2028-05-28' },
  { id: 'mid_autumn', date: '2028-10-03' },
  { id: 'winter_solstice', date: '2028-12-21' },
  // 2029
  { id: 'new_year', date: '2029-01-01' },
  { id: 'spring_festival', date: '2029-02-13' },
  { id: 'lantern', date: '2029-02-27' },
  { id: 'qingming', date: '2029-04-04' },
  { id: 'dragon_boat', date: '2029-06-16' },
  { id: 'mid_autumn', date: '2029-09-22' },
  { id: 'winter_solstice', date: '2029-12-21' },
  // 2030
  { id: 'new_year', date: '2030-01-01' },
  { id: 'spring_festival', date: '2030-02-03' },
  { id: 'lantern', date: '2030-02-17' },
  { id: 'qingming', date: '2030-04-05' },
  { id: 'dragon_boat', date: '2030-06-05' },
  { id: 'mid_autumn', date: '2030-09-12' },
  { id: 'winter_solstice', date: '2030-12-21' },
];

export function detectUpcomingHoliday(now = new Date()) {
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let best = null;

  for (const entry of CALENDAR_DATES) {
    const [y, m, d] = entry.date.split('-').map(Number);
    const entryUtc = Date.UTC(y, m - 1, d);
    const diffDays = Math.round((entryUtc - todayUtc) / (1000 * 60 * 60 * 24));
    // Include festival up to 3 days after it starts or upcoming
    if (diffDays >= -3) {
      if (!best || diffDays < best.daysUntil) {
        best = { id: entry.id, date: entry.date, daysUntil: diffDays };
      }
    }
  }

  // Fallback for dates beyond 2030: use month heuristics
  if (!best) {
    const month = now.getMonth() + 1;
    const fallbackId =
      month === 12 ? 'winter_solstice' :
      month <= 2 ? 'spring_festival' :
      month <= 4 ? 'qingming' :
      month <= 6 ? 'dragon_boat' : 'mid_autumn';
    best = { id: fallbackId, date: '', daysUntil: 7 };
  }

  const meta = HOLIDAYS_META.find((h) => h.id === best.id) || HOLIDAYS_META[0];
  return {
    ...meta,
    upcomingDate: best.date,
    daysUntil: best.daysUntil,
  };
}

export function getHolidayRecommendations(allRecipes, requestedHolidayId = null, now = new Date()) {
  const autoDetected = detectUpcomingHoliday(now);
  const activeMeta = requestedHolidayId
    ? HOLIDAYS_META.find((h) => h.id === requestedHolidayId) || autoDetected
    : autoDetected;

  const activeHoliday =
    activeMeta.id === autoDetected.id
      ? autoDetected
      : { ...activeMeta, upcomingDate: null, daysUntil: null };

  const matchedRecipes = allRecipes.filter((r) => r.holidayTags.includes(activeHoliday.id));

  return {
    autoDetectedHolidayId: autoDetected.id,
    activeHoliday,
    holidays: HOLIDAYS_META.map((h) => ({
      ...h,
      count: allRecipes.filter((r) => r.holidayTags.includes(h.id)).length,
      isAutoDetected: h.id === autoDetected.id,
    })),
    recipes: matchedRecipes,
  };
}
