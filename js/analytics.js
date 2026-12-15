import { localDateKey, mealTotals, startOfWeek } from "./logic.js?v=20261216-1";

const DAY = 24 * 60 * 60 * 1000;
const MUSCLE_RULES = [
  ["胸", /臥推|胸推|夾胸|飛鳥/],
  ["背", /下拉|划船|引體|面拉|硬舉/],
  ["肩", /肩推|側平舉|肩飛鳥/],
  ["腿臀", /深蹲|腿推|腿彎|腿伸|弓箭步|臀推|小腿|羅馬尼亞硬舉/],
  ["手臂", /彎舉|三頭|二頭|錘式/],
  ["核心", /平板|捲腹|抬膝|核心/],
];

function dateOf(value) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function localHour(value) {
  const date = dateOf(value);
  return date ? date.getHours() : -1;
}

function samePeriod(date, start, end) {
  return date && date >= start && date < end;
}

export function periodBounds(period = "week", offset = 0, now = new Date()) {
  let start;
  let end;
  if (period === "month") {
    start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  } else if (period === "year") {
    start = new Date(now.getFullYear() + offset, 0, 1);
    end = new Date(start.getFullYear() + 1, 0, 1);
  } else {
    start = startOfWeek(now, offset);
    end = new Date(start);
    end.setDate(end.getDate() + 7);
    period = "week";
  }
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return { period, offset, start, end };
}

export function formatPeriod(bounds) {
  const { period, start, end } = bounds;
  if (period === "year") return `${start.getFullYear()} 年`;
  if (period === "month") return `${start.getFullYear()} 年 ${start.getMonth() + 1} 月`;
  const last = new Date(end);
  last.setDate(last.getDate() - 1);
  return `${start.getMonth() + 1}/${start.getDate()} – ${last.getMonth() + 1}/${last.getDate()}`;
}

function muscleFor(exerciseName = "", workoutTitle = "") {
  const text = `${exerciseName} ${workoutTitle}`;
  for (const [group, pattern] of MUSCLE_RULES) if (pattern.test(text)) return group;
  return "其他 / 未分類";
}

function volumeOfWorkout(workout) {
  return (workout.exercises || []).reduce((sum, exercise) => sum + (exercise.sets || []).reduce((setSum, set) => {
    const reps = Number(set.reps);
    const weight = Number(set.weightKg);
    return setSum + (Number.isFinite(reps) && Number.isFinite(weight) ? reps * weight : 0);
  }, 0), 0);
}

function loggedMealTotals(meal) {
  const totals = meal.totals;
  return totals && ["caloriesKcal", "proteinG", "carbsG", "fatG"].every((key) => Number.isFinite(Number(totals[key])))
    ? { caloriesKcal: Number(totals.caloriesKcal), proteinG: Number(totals.proteinG), carbsG: Number(totals.carbsG), fatG: Number(totals.fatG) }
    : mealTotals(meal);
}

function bucketsFor(period, bounds, workouts) {
  let count;
  if (period === "year") count = 12;
  else if (period === "month") count = Math.ceil((bounds.end - bounds.start) / (7 * DAY));
  else count = 7;
  const buckets = Array.from({ length: count }, (_, index) => {
    const start = new Date(bounds.start);
    if (period === "year") start.setMonth(index);
    else if (period === "month") start.setDate(start.getDate() + index * 7);
    else start.setDate(start.getDate() + index);
    const end = new Date(start);
    if (period === "year") end.setMonth(end.getMonth() + 1);
    else if (period === "month") end.setDate(end.getDate() + 7);
    else end.setDate(end.getDate() + 1);
    const records = workouts.filter((workout) => {
      const date = dateOf(workout.performedAt);
      return samePeriod(date, start, end);
    });
    const label = period === "year" ? `${index + 1}月` : period === "month" ? `${start.getMonth() + 1}/${start.getDate()}` : ["一", "二", "三", "四", "五", "六", "日"][index];
    return {
      label,
      count: records.length,
      minutes: records.reduce((sum, item) => sum + Number(item.durationMin || 0), 0),
      volume: records.reduce((sum, item) => sum + volumeOfWorkout(item), 0),
      kcal: 0,
    };
  });
  return buckets;
}

function correlation(pairs) {
  if (pairs.length < 5) return null;
  const meanX = pairs.reduce((sum, pair) => sum + pair.x, 0) / pairs.length;
  const meanY = pairs.reduce((sum, pair) => sum + pair.y, 0) / pairs.length;
  const numerator = pairs.reduce((sum, pair) => sum + (pair.x - meanX) * (pair.y - meanY), 0);
  const denomX = Math.sqrt(pairs.reduce((sum, pair) => sum + (pair.x - meanX) ** 2, 0));
  const denomY = Math.sqrt(pairs.reduce((sum, pair) => sum + (pair.y - meanY) ** 2, 0));
  return denomX && denomY ? Math.max(-1, Math.min(1, numerator / (denomX * denomY))) : null;
}

function completedWeekCounts(workouts, target, now = new Date()) {
  const currentWeek = startOfWeek(now);
  return Array.from({ length: 8 }, (_, index) => {
    const start = new Date(currentWeek);
    start.setDate(start.getDate() - index * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const count = workouts.filter((item) => samePeriod(dateOf(item.performedAt), start, end)).length;
    return { start, count, complete: count >= target, current: index === 0 };
  }).reverse();
}

function longestCurrentStreak(workouts, now = new Date()) {
  const dates = [...new Set(workouts.map((item) => localDateKey(item.performedAt)))].sort().reverse();
  if (!dates.length) return 0;
  const today = localDateKey(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = localDateKey(yesterdayDate);
  if (dates[0] !== today && dates[0] !== yesterday) return 0;
  let streak = 1;
  let expected = new Date(`${dates[0]}T00:00:00`);
  for (const key of dates.slice(1)) {
    expected.setDate(expected.getDate() - 1);
    if (localDateKey(expected) !== key) break;
    streak += 1;
  }
  return streak;
}

function longestRecordedStreak(workouts) {
  const dates = [...new Set(workouts.map((item) => localDateKey(item.performedAt)))].sort();
  let best = 0;
  let current = 0;
  let previous = null;
  for (const key of dates) {
    const date = new Date(`${key}T00:00:00`);
    const expected = previous ? new Date(previous) : null;
    if (expected) expected.setDate(expected.getDate() + 1);
    current = expected && localDateKey(expected) === key ? current + 1 : 1;
    best = Math.max(best, current);
    previous = date;
  }
  return best;
}

export function analyzeData(state, period = "week", offset = 0, now = new Date()) {
  const bounds = periodBounds(period, offset, now);
  const workouts = (state.workouts || []).filter((item) => samePeriod(dateOf(item.performedAt), bounds.start, bounds.end));
  const meals = (state.meals || []).filter((item) => samePeriod(dateOf(item.mealAt), bounds.start, bounds.end));
  const volumeByMuscle = {};
  const exerciseVolumes = {};
  const cardio = workouts.filter((item) => item.activityType === "cardio");
  let setCount = 0;
  let repCount = 0;
  let strengthVolume = 0;
  for (const workout of workouts) {
    for (const exercise of workout.exercises || []) {
      const muscle = muscleFor(exercise.name, workout.title);
      for (const set of exercise.sets || []) {
        const reps = Number(set.reps) || 0;
        const weight = Number(set.weightKg) || 0;
        const volume = reps * weight;
        setCount += 1;
        repCount += reps;
        strengthVolume += volume;
        volumeByMuscle[muscle] = (volumeByMuscle[muscle] || 0) + volume;
        exerciseVolumes[exercise.name] = (exerciseVolumes[exercise.name] || 0) + volume;
      }
    }
  }
  const nutrition = meals.reduce((sum, meal) => {
    const totals = loggedMealTotals(meal);
    return {
      caloriesKcal: sum.caloriesKcal + totals.caloriesKcal,
      proteinG: sum.proteinG + totals.proteinG,
      carbsG: sum.carbsG + totals.carbsG,
      fatG: sum.fatG + totals.fatG,
    };
  }, { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  const mealDays = new Set(meals.map((meal) => localDateKey(meal.mealAt))).size;
  const macroKcal = { protein: nutrition.proteinG * 4, carbs: nutrition.carbsG * 4, fat: nutrition.fatG * 9 };
  const macroKcalTotal = macroKcal.protein + macroKcal.carbs + macroKcal.fat;
  const mealTiming = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  meals.forEach((meal) => {
    const hour = localHour(meal.mealAt);
    if (hour >= 5 && hour < 11) mealTiming.breakfast += 1;
    else if (hour >= 11 && hour < 15) mealTiming.lunch += 1;
    else if (hour >= 17 && hour < 22) mealTiming.dinner += 1;
    else mealTiming.snack += 1;
  });
  const dailyMeals = new Map();
  meals.forEach((meal) => {
    const key = localDateKey(meal.mealAt);
    const total = loggedMealTotals(meal);
    dailyMeals.set(key, (dailyMeals.get(key) || 0) + total.caloriesKcal);
  });
  const dailyVolume = new Map();
  workouts.forEach((workout) => {
    if (workout.activityType !== "strength") return;
    const key = localDateKey(workout.performedAt);
    const volume = volumeOfWorkout(workout);
    if (volume > 0) dailyVolume.set(key, (dailyVolume.get(key) || 0) + volume);
  });
  const pairs = [...dailyMeals].filter(([key]) => dailyVolume.has(key)).map(([key, kcal]) => ({ x: kcal, y: dailyVolume.get(key) }));
  const heartRateRecords = cardio.filter((item) => Number(item.avgHeartRateBpm) > 0);
  const avgHeartRate = heartRateRecords.length ? Math.round(heartRateRecords.reduce((sum, item) => sum + Number(item.avgHeartRateBpm), 0) / heartRateRecords.length) : null;
  const buckets = bucketsFor(bounds.period, bounds, workouts);
  const target = Math.max(1, Number(state.profile?.weeklyTargetSessions || 4));
  const weeklyProgress = completedWeekCounts(state.workouts || [], target, now);
  const fullWeeks = weeklyProgress.slice(0, -1);
  const createdAt = dateOf(state.profile?.createdAt);
  const firstObservedDate = createdAt || (state.workouts || []).map((item) => dateOf(item.performedAt)).filter(Boolean).sort((a, b) => a - b)[0] || null;
  const firstEligibleWeek = firstObservedDate ? startOfWeek(firstObservedDate) : null;
  if (firstEligibleWeek) firstEligibleWeek.setDate(firstEligibleWeek.getDate() + 7);
  const eligibleWeeks = fullWeeks.filter((item) => !firstEligibleWeek || item.start >= firstEligibleWeek);
  const achievedWeeks = eligibleWeeks.filter((item) => item.complete).length;
  const goalRate = eligibleWeeks.length ? Math.round((achievedWeeks / eligibleWeeks.length) * 100) : null;
  const currentWorkoutDays = new Set(workouts.map((item) => localDateKey(item.performedAt))).size;
  const allWorkoutDays = new Set((state.workouts || []).map((item) => localDateKey(item.performedAt))).size;
  const workoutWeekCounts = new Map();
  (state.workouts || []).forEach((item) => {
    const date = dateOf(item.performedAt);
    if (!date) return;
    const key = localDateKey(startOfWeek(date));
    workoutWeekCounts.set(key, (workoutWeekCounts.get(key) || 0) + 1);
  });
  const totalGoalWeeks = [...workoutWeekCounts.values()].filter((count) => count >= target).length;
  const totalWorkouts = state.workouts?.length || 0;
  const streak = longestCurrentStreak(state.workouts || [], now);
  const activeGroups = Object.entries(volumeByMuscle).filter(([name, value]) => name !== "其他 / 未分類" && value > 0);
  const largestGroupShare = activeGroups.length ? Math.max(...activeGroups.map(([, value]) => value)) / activeGroups.reduce((sum, [, value]) => sum + value, 0) : 1;
  const badgeChecks = [
    { name: "第一步", detail: "完成首次運動紀錄", earned: totalWorkouts >= 1, progress: Math.min(totalWorkouts, 1), goal: 1 },
    { name: "本週達標", detail: `本週完成 ${target} 次運動`, earned: weeklyProgress.at(-1).count >= target, progress: weeklyProgress.at(-1).count, goal: target },
    { name: "四週穩定", detail: "最近四個完整週至少三週達標", earned: fullWeeks.slice(-4).filter((item) => item.complete).length >= 3, progress: fullWeeks.slice(-4).filter((item) => item.complete).length, goal: 3 },
    { name: "七日連續", detail: "曾連續七天都有運動紀錄", earned: longestRecordedStreak(state.workouts || []) >= 7, progress: Math.min(longestRecordedStreak(state.workouts || []), 7), goal: 7 },
    { name: "均衡訓練", detail: "三個以上肌群有訓練，且單一肌群不超過總量 65%", earned: activeGroups.length >= 3 && largestGroupShare <= 0.65, progress: activeGroups.length, goal: 3 },
    { name: "力量新高", detail: "同一動作最近一次訓練量高於前一次", earned: [...new Set((state.workouts || []).flatMap((workout) => (workout.exercises || []).map((exercise) => exercise.name)))].filter(Boolean).some((name) => {
      const sessions = (state.workouts || []).filter((item) => (item.exercises || []).some((exercise) => exercise.name === name)).sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt)).slice(0, 2);
      if (sessions.length < 2) return false;
      const volumes = sessions.map((workout) => (workout.exercises || []).filter((exercise) => exercise.name === name).reduce((sum, exercise) => sum + (exercise.sets || []).reduce((inner, set) => inner + (Number(set.reps) || 0) * (Number(set.weightKg) || 0), 0), 0));
      return volumes[0] > volumes[1];
    }), progress: 0, goal: 1 },
    { name: "有氧探索者", detail: "累積 10 次有氧紀錄", earned: (state.workouts || []).filter((item) => item.activityType === "cardio").length >= 10, progress: Math.min((state.workouts || []).filter((item) => item.activityType === "cardio").length, 10), goal: 10 },
  ];
  const points = allWorkoutDays * 10 + totalGoalWeeks * 20;
  const treeStages = ["種子", "發芽", "幼苗", "小樹", "成樹"];
  const treeThresholdsMinutes = [0, 60, 300, 900, 1800];
  const totalTrainingMinutes = (state.workouts || []).reduce((sum, item) => sum + Math.max(0, Number(item.durationMin) || 0), 0);
  const treeStageIndex = treeThresholdsMinutes.reduce((stage, threshold, index) => totalTrainingMinutes >= threshold ? index : stage, 0);
  const currentTreeThreshold = treeThresholdsMinutes[treeStageIndex];
  const nextTreeThreshold = treeThresholdsMinutes[Math.min(treeStageIndex + 1, treeThresholdsMinutes.length - 1)];
  return {
    bounds, workouts, meals, buckets, nutrition, mealDays, macroKcal,
    macroShares: macroKcalTotal ? Object.fromEntries(Object.entries(macroKcal).map(([key, value]) => [key, Math.round(value / macroKcalTotal * 100)])) : null,
    mealTiming, volumeByMuscle, exerciseVolumes, strengthVolume, setCount, repCount,
    cardioMinutes: cardio.reduce((sum, item) => sum + Number(item.durationMin || 0), 0),
    cardioCount: cardio.length, cardioAvgHeartRateBpm: avgHeartRate,
    heartRateCoverage: cardio.length ? heartRateRecords.length / cardio.length : 0,
    dailyMealWorkoutCorrelation: correlation(pairs), pairedDays: pairs.length,
    weeklyProgress, goalRate, currentWorkoutDays, streak, allWorkoutDays,
    points, totalGoalWeeks, totalTrainingMinutes,
    treeStage: treeStages[treeStageIndex], treeStageIndex,
    treeNextStage: treeStages[Math.min(treeStageIndex + 1, treeStages.length - 1)],
    treeCurrentThresholdMinutes: currentTreeThreshold,
    treeNextThresholdMinutes: nextTreeThreshold,
    treeProgress: nextTreeThreshold === currentTreeThreshold ? 100 : Math.min(100, Math.round((totalTrainingMinutes - currentTreeThreshold) / (nextTreeThreshold - currentTreeThreshold) * 100)),
    badges: badgeChecks,
  };
}

export function buildWeeklyAIContext(state, week, summary) {
  const current = analyzeData(state, "week", 0, week.start);
  const previousBounds = periodBounds("week", -1, week.start);
  const previous = analyzeData(state, "week", -1, week.start);
  const thisWeekStart = startOfWeek(new Date());
  const isCurrentWeek = localDateKey(thisWeekStart) === localDateKey(week.start);
  const elapsedDays = isCurrentWeek ? Math.min(7, Math.max(1, Math.floor((new Date() - thisWeekStart) / DAY) + 1)) : 7;
  const sortedMuscles = Object.entries(current.volumeByMuscle).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return {
    ...summary,
    currentWeekVolumeKgReps: Math.round(current.strengthVolume),
    previousWeekVolumeKgReps: Math.round(previous.strengthVolume),
    volumeChangePercent: previous.strengthVolume ? Math.round((current.strengthVolume - previous.strengthVolume) / previous.strengthVolume * 100) : null,
    setCount: current.setCount,
    topMuscleGroups: sortedMuscles.map(([group, volume]) => `${group}:${Math.round(volume)}`),
    recordedCardioAverageHeartRateBpm: current.cardioAvgHeartRateBpm,
    cardioHeartRateCoveragePercent: Math.round(current.heartRateCoverage * 100),
    weekProgressDays: elapsedDays,
    isCurrentWeekInProgress: isCurrentWeek,
    previousWeekStart: localDateKey(previousBounds.start),
  };
}
