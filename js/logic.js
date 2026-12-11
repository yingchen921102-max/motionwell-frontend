export const GOALS = {
  habit: { label: "養成習慣", description: "穩定建立每週運動節奏" },
  strength: { label: "提升肌力", description: "紀錄重量與訓練進步" },
  endurance: { label: "提升心肺", description: "追蹤有氧時間與心率" },
};

export const ACTIVITY_LABELS = { strength: "重訓", cardio: "有氧" };
export const STATUS_LABELS = { planned: "已安排", completed: "已完成", skipped: "已跳過", cancelled: "已取消" };
export const WEEKDAY_NAMES = ["週一", "週二", "週三", "週四", "週五", "週六", "週日"];

export function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function fromDateKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

export function startOfWeek(value = new Date(), offset = 0) {
  const date = value instanceof Date ? new Date(value) : fromDateKey(value);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + (offset * 7));
  return date;
}

export function getWeekView(offset = 0, now = new Date()) {
  const start = startOfWeek(now, offset);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    return { date, key: localDateKey(date), dayName: WEEKDAY_NAMES[index], dayNumber: date.getDate(), month: date.getMonth() + 1 };
  });
  return { start, end, startKey: localDateKey(start), endKey: localDateKey(end), key: localDateKey(start), days, offset };
}

export function inWeek(value, week) {
  const key = localDateKey(value);
  return key >= week.startKey && key <= week.endKey;
}

export function workoutsForWeek(workouts, week) {
  return workouts.filter((workout) => inWeek(workout.performedAt, week)).sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt));
}

export function plansForWeek(plans, week) {
  return plans.filter((plan) => inWeek(plan.scheduledAt, week)).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
}

export function mealsForWeek(meals, week) {
  return meals.filter((meal) => inWeek(meal.mealAt, week)).sort((a, b) => new Date(b.mealAt) - new Date(a.mealAt));
}

export function summarizeWeek(state, week) {
  const workouts = workoutsForWeek(state.workouts, week);
  const plans = plansForWeek(state.plans, week);
  const completedPlans = plans.filter((plan) => plan.status === "completed").length;
  const minutes = workouts.reduce((sum, item) => sum + Number(item.durationMin || 0), 0);
  const heartRates = workouts.map((item) => Number(item.avgHeartRateBpm)).filter((value) => Number.isFinite(value) && value > 0);
  const days = week.days.map((day) => {
    const dayWorkouts = workouts.filter((item) => localDateKey(item.performedAt) === day.key);
    return { ...day, count: dayWorkouts.length, minutes: dayWorkouts.reduce((sum, item) => sum + Number(item.durationMin || 0), 0) };
  });
  return {
    workouts,
    plans,
    days,
    activityCount: workouts.length,
    plannedCount: plans.filter((plan) => plan.status !== "cancelled").length,
    completedPlanCount: completedPlans,
    totalMinutes: minutes,
    avgHeartRateBpm: heartRates.length ? Math.round(heartRates.reduce((sum, value) => sum + value, 0) / heartRates.length) : null,
    cardioMinutes: workouts.filter((item) => item.activityType === "cardio").reduce((sum, item) => sum + Number(item.durationMin || 0), 0),
    strengthSessions: workouts.filter((item) => item.activityType === "strength").length,
  };
}

export function compareWeeks(state, week) {
  const lastWeek = getWeekView(week.offset - 1);
  const current = summarizeWeek(state, week);
  const previous = summarizeWeek(state, lastWeek);
  const difference = current.totalMinutes - previous.totalMinutes;
  const percentage = previous.totalMinutes ? Math.round((difference / previous.totalMinutes) * 100) : (current.totalMinutes ? 100 : 0);
  return { current, previous, difference, percentage };
}

export function formatDate(value, options = { month: "short", day: "numeric" }) {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("zh-TW", options).format(date);
}

export function formatTime(value) {
  return new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

export function formatWeekRange(week) {
  const sameMonth = week.start.getMonth() === week.end.getMonth();
  const startText = `${week.start.getFullYear()} 年 ${week.start.getMonth() + 1} 月 ${week.start.getDate()} 日`;
  const endText = sameMonth ? `${week.end.getDate()} 日` : `${week.end.getMonth() + 1} 月 ${week.end.getDate()} 日`;
  return `${startText} - ${endText}`;
}

export function formatLongDate(value) {
  return new Intl.DateTimeFormat("zh-TW", { year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(new Date(value));
}

export function getTodayPlans(plans, now = new Date()) {
  const todayKey = localDateKey(now);
  return plans.filter((plan) => localDateKey(plan.scheduledAt) === todayKey && ["planned", "completed"].includes(plan.status)).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
}

export function totalWorkoutSets(workout) {
  return (workout.exercises ?? []).reduce((sum, exercise) => sum + (exercise.sets ?? []).length, 0);
}

export function formatNumber(value) {
  return new Intl.NumberFormat("zh-TW").format(Number(value || 0));
}

export function getGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 11) return "早安";
  if (hour < 17) return "午安";
  return "晚安";
}

export function mealTotals(meal) {
  return (meal.items ?? []).reduce((total, item) => ({
    caloriesKcal: total.caloriesKcal + Number(item.caloriesKcal || 0),
    proteinG: total.proteinG + Number(item.proteinG || 0),
    carbsG: total.carbsG + Number(item.carbsG || 0),
    fatG: total.fatG + Number(item.fatG || 0),
  }), { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
}
