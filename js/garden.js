export const TREE_STAGES = [
  { name: "種子", thresholdMinutes: 0, symbol: "🌰" },
  { name: "發芽", thresholdMinutes: 60, symbol: "🌱" },
  { name: "幼樹", thresholdMinutes: 300, symbol: "🌿" },
  { name: "枝葉茂密", thresholdMinutes: 900, symbol: "🌳" },
  { name: "開花結果", thresholdMinutes: 1800, symbol: "🌸" },
];

export const GARDEN_DECORATIONS = [
  { id: "garden-stone", name: "園石", symbol: "🪨", thresholdMinutes: 30, rarity: "常見", layer: "ground" },
  { id: "wildflowers", name: "野花叢", symbol: "🌼", thresholdMinutes: 90, rarity: "常見", layer: "ground" },
  { id: "wood-sign", name: "木製指示牌", symbol: "🪧", thresholdMinutes: 150, rarity: "常見", layer: "ground" },
  { id: "mushroom-house", name: "蘑菇小屋", symbol: "🍄", thresholdMinutes: 240, rarity: "少見", layer: "ground" },
  { id: "birdhouse", name: "鳥屋", symbol: "🐦", thresholdMinutes: 360, rarity: "少見", layer: "tree" },
  { id: "stone-lantern", name: "石燈籠", symbol: "🏮", thresholdMinutes: 540, rarity: "稀有", layer: "ground" },
  { id: "pond", name: "小池塘", symbol: "🪷", thresholdMinutes: 750, rarity: "稀有", layer: "ground" },
  { id: "moon-arch", name: "月光拱門", symbol: "🌙", thresholdMinutes: 1050, rarity: "珍藏", layer: "sky" },
  { id: "ginkgo-bench", name: "銀杏長椅", symbol: "🪑", thresholdMinutes: 1500, rarity: "珍藏", layer: "ground" },
  { id: "new-year-lantern", name: "新春燈籠", symbol: "🏮", thresholdMinutes: 120, rarity: "節慶限定", layer: "tree", event: "lunar-new-year" },
  { id: "mid-autumn-moon", name: "中秋月兔", symbol: "🐇", thresholdMinutes: 0, rarity: "節慶限定", layer: "sky", event: "mid-autumn" },
  { id: "winter-star", name: "冬日星燈", symbol: "⭐", thresholdMinutes: 0, rarity: "節慶限定", layer: "tree", event: "winter" },
];

export const GARDEN_EVENTS = {
  "lunar-new-year": { name: "農曆新年", window: "農曆年前兩週至元宵", mission: "活動期間累積 120 分鐘，或在 3 個不同日期留下運動紀錄。" },
  "mid-autumn": { name: "中秋節", window: "中秋節前兩週", mission: "活動期間累積 90 分鐘；可分日完成。" },
  winter: { name: "冬日節慶", window: "12 月 1 日至 25 日", mission: "活動期間累積 120 分鐘；可分日完成。" },
};

export function getHabitTreeProgress(totalMinutes = 0) {
  const minutes = Math.max(0, Number(totalMinutes) || 0);
  const stageIndex = TREE_STAGES.reduce((current, stage, index) => minutes >= stage.thresholdMinutes ? index : current, 0);
  const current = TREE_STAGES[stageIndex];
  const next = TREE_STAGES[Math.min(stageIndex + 1, TREE_STAGES.length - 1)];
  const complete = stageIndex === TREE_STAGES.length - 1;
  const progress = complete ? 100 : Math.min(100, Math.round((minutes - current.thresholdMinutes) / (next.thresholdMinutes - current.thresholdMinutes) * 100));
  return { minutes, stageIndex, stage: current, nextStage: complete ? null : next, progress, complete };
}

const HOLIDAY_DATES = {
  "lunar-new-year": { 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3] },
  "mid-autumn": { 2026: [9, 25], 2027: [9, 15], 2028: [10, 3], 2029: [9, 22], 2030: [9, 12] },
};

export function getGardenEventStatus(state, eventId, now = new Date()) {
  let start;
  let end;
  let requiredMinutes;
  if (eventId === "winter") {
    start = new Date(now.getFullYear(), 11, 1);
    end = new Date(now.getFullYear(), 11, 26);
    requiredMinutes = 120;
  } else {
    const yearData = HOLIDAY_DATES[eventId];
    const holidayParts = yearData?.[now.getFullYear()];
    if (!holidayParts) return { active: false, eligible: false, progressMinutes: 0, activeDays: 0, remainingMinutes: requiredMinutes || null };
    const holiday = new Date(now.getFullYear(), holidayParts[0] - 1, holidayParts[1]);
    start = new Date(holiday);
    start.setDate(start.getDate() - 14);
    end = new Date(holiday);
    end.setDate(end.getDate() + (eventId === "lunar-new-year" ? 15 : 1));
    requiredMinutes = eventId === "lunar-new-year" ? 120 : 90;
  }
  const active = now >= start && now < end;
  const workouts = (state.workouts || []).filter((item) => {
    const date = new Date(item.performedAt);
    return !Number.isNaN(date.getTime()) && date >= start && date < end;
  });
  const progressMinutes = workouts.reduce((sum, item) => sum + Math.max(0, Number(item.durationMin) || 0), 0);
  const activeDays = new Set(workouts.map((item) => new Date(item.performedAt).toISOString().slice(0, 10))).size;
  const eligible = active && (eventId === "lunar-new-year" ? progressMinutes >= requiredMinutes || activeDays >= 3 : progressMinutes >= requiredMinutes);
  return { active, eligible, progressMinutes, activeDays, requiredMinutes, remainingMinutes: Math.max(0, requiredMinutes - progressMinutes) };
}

export function getDecorationStatus(totalMinutes = 0, unlockedIds = [], state = {}, now = new Date()) {
  const minutes = Math.max(0, Number(totalMinutes) || 0);
  const unlocked = new Set(unlockedIds);
  return GARDEN_DECORATIONS.map((item) => ({
    ...item,
    unlocked: unlocked.has(item.id),
    ...(item.event ? { ...getGardenEventStatus(state, item.event, now) } : {}),
    available: item.event ? getGardenEventStatus(state, item.event, now).eligible : minutes >= item.thresholdMinutes,
    remainingMinutes: item.event ? getGardenEventStatus(state, item.event, now).remainingMinutes : Math.max(0, item.thresholdMinutes - minutes),
  }));
}

export function placeDecoration(scene, decorationId, x, y) {
  const items = Array.isArray(scene?.items) ? [...scene.items] : [];
  return {
    sceneId: scene?.sceneId || "my-garden",
    items: [...items, {
      instanceId: globalThis.crypto?.randomUUID?.() || `garden-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      decorationId,
      x: Math.max(0.04, Math.min(0.96, Number(x) || 0.5)),
      y: Math.max(0.12, Math.min(0.94, Number(y) || 0.7)),
      scale: 1,
      rotation: 0,
      layer: GARDEN_DECORATIONS.find((item) => item.id === decorationId)?.layer || "ground",
    }],
  };
}
