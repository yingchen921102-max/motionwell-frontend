const STORAGE_KEY = "motionwell.prototype.v1";
const AUTH_KEY = "motionwell.prototype.authenticated";

const localDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const atLocalTime = (date, hour, minute = 0) => {
  const copy = new Date(date);
  copy.setHours(hour, minute, 0, 0);
  return copy.toISOString();
};

const shiftDay = (date, days) => {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
};

const uid = () => globalThis.crypto?.randomUUID?.() ?? `mw-${Date.now()}-${Math.random().toString(16).slice(2)}`;

function createInitialState(now = new Date()) {
  const monday = new Date(now);
  const weekday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - weekday);
  monday.setHours(0, 0, 0, 0);
  const tuesday = shiftDay(monday, 1);
  const wednesday = shiftDay(monday, 2);
  const thursday = shiftDay(monday, 3);
  const saturday = shiftDay(monday, 5);

  const workout = (daysAgo, values) => ({
    id: uid(),
    performedAt: atLocalTime(shiftDay(now, -daysAgo), 18, 15),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...values,
  });

  return {
    profile: {
      displayName: "Alex Chen",
      email: "alex.chen@example.com",
      photoURL: "",
      primaryGoal: "habit",
      weeklyTargetSessions: 4,
      timeZone: "Asia/Taipei",
      setupComplete: false,
      aiConsentAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    plans: [
      { id: uid(), title: "下肢力量訓練", activityType: "strength", scheduledAt: atLocalTime(tuesday, 18, 30), timeZone: "Asia/Taipei", plannedDurationMin: 45, reminderEnabled: true, status: "completed", completedWorkoutId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: uid(), title: "輕鬆慢跑", activityType: "cardio", scheduledAt: atLocalTime(thursday, 7, 30), timeZone: "Asia/Taipei", plannedDurationMin: 35, reminderEnabled: true, status: "completed", completedWorkoutId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: uid(), title: "上肢與核心", activityType: "strength", scheduledAt: atLocalTime(now, 18, 30), timeZone: "Asia/Taipei", plannedDurationMin: 50, reminderEnabled: true, status: "planned", completedWorkoutId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: uid(), title: "週末恢復跑", activityType: "cardio", scheduledAt: atLocalTime(saturday, 9, 0), timeZone: "Asia/Taipei", plannedDurationMin: 30, reminderEnabled: false, status: "planned", completedWorkoutId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    ],
    workouts: [
      workout(4, { activityType: "strength", title: "全身肌力", durationMin: 42, avgHeartRateBpm: 128, notes: "狀態不錯，動作保持穩定。", exercises: [
        { name: "深蹲", sets: [{ setNo: 1, reps: 10, weightKg: 35 }, { setNo: 2, reps: 10, weightKg: 35 }, { setNo: 3, reps: 8, weightKg: 40 }] },
        { name: "啞鈴臥推", sets: [{ setNo: 1, reps: 10, weightKg: 12 }, { setNo: 2, reps: 10, weightKg: 12 }] },
      ] }),
      workout(2, { activityType: "cardio", title: "晨間慢跑", durationMin: 35, distanceKm: 4.2, avgHeartRateBpm: 146, notes: "輕鬆完成。", exercises: [] }),
      workout(1, { activityType: "strength", title: "下肢力量訓練", durationMin: 46, avgHeartRateBpm: 132, exercises: [
        { name: "腿推", sets: [{ setNo: 1, reps: 12, weightKg: 70 }, { setNo: 2, reps: 10, weightKg: 80 }] },
        { name: "羅馬尼亞硬舉", sets: [{ setNo: 1, reps: 10, weightKg: 35 }, { setNo: 2, reps: 10, weightKg: 35 }] },
      ] }),
    ],
    meals: [
      { id: uid(), mealAt: atLocalTime(wednesday, 12, 20), items: [{ name: "烤雞胸藜麥沙拉", portionText: "約 1 份", caloriesKcal: 485, proteinG: 36, carbsG: 48, fatG: 15 }], totals: { caloriesKcal: 485, proteinG: 36, carbsG: 48, fatG: 15 }, inputMethod: "manual", confirmedAt: atLocalTime(wednesday, 12, 23), createdAt: atLocalTime(wednesday, 12, 23), updatedAt: atLocalTime(wednesday, 12, 23) },
    ],
    weeklyReports: {},
    reminderDismissed: [],
  };
}

function createEmptyState() {
  const now = new Date().toISOString();
  return {
    profile: { displayName: "示範使用者", email: "demo@example.com", photoURL: "", primaryGoal: "habit", weeklyTargetSessions: 4, timeZone: "Asia/Taipei", setupComplete: false, aiConsentAt: null, createdAt: now, updatedAt: now },
    plans: [], workouts: [], meals: [], weeklyReports: {}, reminderDismissed: [],
  };
}

function readState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return createInitialState();
    const parsed = JSON.parse(stored);
    const defaults = createInitialState();
    return {
      ...defaults,
      ...parsed,
      profile: { ...defaults.profile, ...(parsed.profile ?? {}) },
      plans: Array.isArray(parsed.plans) ? parsed.plans : defaults.plans,
      workouts: Array.isArray(parsed.workouts) ? parsed.workouts : defaults.workouts,
      meals: Array.isArray(parsed.meals) ? parsed.meals : defaults.meals,
      weeklyReports: parsed.weeklyReports && typeof parsed.weeklyReports === "object" ? parsed.weeklyReports : {},
      reminderDismissed: Array.isArray(parsed.reminderDismissed) ? parsed.reminderDismissed : [],
    };
  } catch (error) {
    console.warn("Prototype data could not be read. Starting with demo data.", error);
    return createInitialState();
  }
}

let state = readState();

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  return getState();
}

function getState() {
  return structuredClone(state);
}

export const repository = {
  getState,
  isAuthenticated() {
    return sessionStorage.getItem(AUTH_KEY) === "true";
  },
  signIn() {
    sessionStorage.setItem(AUTH_KEY, "true");
    return getState();
  },
  signOut() {
    sessionStorage.removeItem(AUTH_KEY);
  },
  completeSetup({ primaryGoal, weeklyTargetSessions }) {
    state.profile = { ...state.profile, primaryGoal, weeklyTargetSessions: Number(weeklyTargetSessions), setupComplete: true, updatedAt: new Date().toISOString() };
    return persist();
  },
  updateProfile(changes) {
    state.profile = { ...state.profile, ...changes, updatedAt: new Date().toISOString() };
    return persist();
  },
  savePlan(input) {
    const now = new Date().toISOString();
    const existingIndex = state.plans.findIndex((plan) => plan.id === input.id);
    const item = { ...input, id: input.id || uid(), createdAt: existingIndex >= 0 ? state.plans[existingIndex].createdAt : now, updatedAt: now };
    if (existingIndex >= 0) state.plans.splice(existingIndex, 1, item);
    else state.plans.push(item);
    persist();
    return item;
  },
  deletePlan(id) {
    state.plans = state.plans.filter((plan) => plan.id !== id);
    state.workouts = state.workouts.map((workout) => workout.planId === id ? { ...workout, planId: null } : workout);
    return persist();
  },
  saveWorkout(input) {
    const now = new Date().toISOString();
    const existingIndex = state.workouts.findIndex((workout) => workout.id === input.id);
    const item = { ...input, id: input.id || uid(), createdAt: existingIndex >= 0 ? state.workouts[existingIndex].createdAt : now, updatedAt: now };
    if (existingIndex >= 0) state.workouts.splice(existingIndex, 1, item);
    else state.workouts.push(item);
    if (item.planId) {
      const plan = state.plans.find((entry) => entry.id === item.planId);
      if (plan) {
        plan.status = "completed";
        plan.completedWorkoutId = item.id;
        plan.updatedAt = now;
      }
    }
    persist();
    return item;
  },
  deleteWorkout(id) {
    state.workouts = state.workouts.filter((workout) => workout.id !== id);
    state.plans = state.plans.map((plan) => plan.completedWorkoutId === id ? { ...plan, status: "planned", completedWorkoutId: null, updatedAt: new Date().toISOString() } : plan);
    return persist();
  },
  saveMeal(input) {
    const now = new Date().toISOString();
    const existingIndex = state.meals.findIndex((meal) => meal.id === input.id);
    const { image, imageData, photoUrl, ...safeInput } = input;
    const item = { ...safeInput, id: input.id || uid(), confirmedAt: now, createdAt: existingIndex >= 0 ? state.meals[existingIndex].createdAt : now, updatedAt: now };
    if (existingIndex >= 0) state.meals.splice(existingIndex, 1, item);
    else state.meals.push(item);
    persist();
    return item;
  },
  deleteMeal(id) {
    state.meals = state.meals.filter((meal) => meal.id !== id);
    return persist();
  },
  saveWeeklyReport(weekKey, report) {
    state.weeklyReports[weekKey] = { ...report, weekKey, generatedAt: new Date().toISOString() };
    return persist();
  },
  markReminderDismissed(planId) {
    if (!state.reminderDismissed.includes(planId)) state.reminderDismissed.push(planId);
    return persist();
  },
  exportData() {
    const data = getState();
    return JSON.stringify(data, null, 2);
  },
  deleteAllData() {
    state = createEmptyState();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    sessionStorage.removeItem(AUTH_KEY);
  },
  clearLocalState() {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(AUTH_KEY);
  },
};

export { localDate, atLocalTime, uid };
