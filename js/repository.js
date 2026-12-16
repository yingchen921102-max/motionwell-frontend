import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { GoogleAuthProvider, deleteUser, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { auth, db } from "./firebase-client.js?v=20261216-2";

const nowIso = () => new Date().toISOString();
const clone = (value) => structuredClone(value);
const uid = () => globalThis.crypto?.randomUUID?.() ?? `mw-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const localDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const atLocalTime = (date, hour, minute = 0) => {
  const copy = new Date(date);
  copy.setHours(hour, minute, 0, 0);
  return copy.toISOString();
};

function asTimestamp(value) {
  if (value instanceof Timestamp) return value;
  if (value?.toDate instanceof Function) return Timestamp.fromDate(value.toDate());
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("日期格式無效，請重新選擇時間。");
  return Timestamp.fromDate(date);
}

function asIso(value) {
  if (value == null) return null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value?.toDate instanceof Function) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

function toCache(docSnapshot) {
  const raw = docSnapshot.data();
  const result = { ...raw, id: docSnapshot.id };
  ["scheduledAt", "performedAt", "mealAt", "weekStart", "weekEnd", "confirmedAt", "createdAt", "updatedAt", "generatedAt", "aiConsentAt", "aiNutritionConsentAt", "unlockedAt"].forEach((key) => {
    if (key in result) result[key] = asIso(result[key]);
  });
  return result;
}

function emptyState(user = null) {
  return {
    profile: {
      displayName: user?.displayName || "使用者",
      email: user?.email || "",
      photoURL: user?.photoURL || "",
      primaryGoal: "habit",
      weeklyTargetSessions: 4,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Taipei",
      setupComplete: false,
      aiConsentAt: null,
      ageYears: null,
      heightCm: null,
      currentWeightKg: null,
      energyFormulaCoefficient: null,
      activityLevel: null,
      aiNutritionConsentAt: null,
      createdAt: null,
      updatedAt: null,
    },
    plans: [],
    workouts: [],
    meals: [],
    weeklyReports: {},
    mealDayStatuses: [],
    gardenUnlocks: [],
    gardenScene: { sceneId: "my-garden", items: [] },
    reminderDismissed: [],
  };
}

let activeUser = null;
let state = emptyState();

function userRef(uidValue = activeUser?.uid) {
  if (!uidValue) throw new Error("登入狀態已失效，請重新登入。");
  return doc(db, "users", uidValue);
}

function subcollection(name) {
  if (!activeUser?.uid) throw new Error("登入狀態已失效，請重新登入。");
  return collection(db, "users", activeUser.uid, name);
}

async function readRows(name) {
  const result = await getDocs(subcollection(name));
  return result.docs.map(toCache);
}

async function loadUser(user) {
  activeUser = user;
  const ref = userRef(user.uid);
  const profileSnapshot = await getDoc(ref);
  if (!profileSnapshot.exists()) {
    const profile = {
      displayName: user.displayName || "使用者",
      email: user.email || "",
      photoURL: user.photoURL || "",
      primaryGoal: "habit",
      weeklyTargetSessions: 4,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Taipei",
      aiConsentAt: null,
      ageYears: null,
      heightCm: null,
      currentWeightKg: null,
      energyFormulaCoefficient: null,
      activityLevel: null,
      aiNutritionConsentAt: null,
      setupComplete: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    state = emptyState(user);
    state.profile = { ...state.profile, ...profile, createdAt: nowIso(), updatedAt: nowIso() };
    return state;
  }

  const [plans, workouts, meals, reports, mealDayStatuses, gardenUnlocks, gardenSnapshot] = await Promise.all([
    readRows("plans"),
    readRows("workouts"),
    readRows("mealRecords"),
    readRows("weeklyReports"),
    readRows("mealDayStatus"),
    readRows("gardenUnlocks"),
    getDoc(doc(db, "users", user.uid, "gardenState", "main")),
  ]);
  const profile = toCache(profileSnapshot);
  delete profile.id;
  state = {
    profile: { ...emptyState(user).profile, ...profile, setupComplete: profile.setupComplete !== false },
    plans: plans.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)),
    workouts: workouts.sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt)),
    meals: meals.sort((a, b) => new Date(b.mealAt) - new Date(a.mealAt)),
    weeklyReports: Object.fromEntries(reports.map((report) => [report.id, report])),
    mealDayStatuses,
    gardenUnlocks,
    gardenScene: gardenSnapshot.exists() ? { ...toCache(gardenSnapshot), id: undefined } : { sceneId: "my-garden", items: [] },
    reminderDismissed: [],
  };
  return state;
}

function requireSignedIn() {
  if (!activeUser || auth.currentUser?.uid !== activeUser.uid) throw new Error("登入狀態已失效，請重新登入。");
  return activeUser.uid;
}

function touchArray(items, next) {
  const index = items.findIndex((item) => item.id === next.id);
  if (index < 0) return [...items, next];
  const output = [...items];
  output[index] = next;
  return output;
}

function normalizePlan(input, existing) {
  return {
    title: String(input.title || "").trim(),
    activityType: input.activityType,
    scheduledAt: asTimestamp(input.scheduledAt),
    timeZone: input.timeZone || state.profile.timeZone || "Asia/Taipei",
    plannedDurationMin: input.plannedDurationMin == null || input.plannedDurationMin === "" ? null : Number(input.plannedDurationMin),
    reminderEnabled: Boolean(input.reminderEnabled),
    status: input.status || "planned",
    completedWorkoutId: input.completedWorkoutId || null,
    createdAt: existing?.createdAt ? asTimestamp(existing.createdAt) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function normalizeWorkout(input, existing) {
  return {
    activityType: input.activityType,
    title: String(input.title || "").trim(),
    performedAt: asTimestamp(input.performedAt),
    durationMin: Number(input.durationMin),
    distanceKm: input.distanceKm == null || input.distanceKm === "" ? null : Number(input.distanceKm),
    avgHeartRateBpm: input.avgHeartRateBpm == null || input.avgHeartRateBpm === "" ? null : Number(input.avgHeartRateBpm),
    notes: input.notes ? String(input.notes).slice(0, 500) : null,
    planId: input.planId || null,
    exercises: Array.isArray(input.exercises) ? input.exercises.map((exercise) => ({
      name: String(exercise.name || "").trim(),
      sets: (exercise.sets || []).map((set, index) => ({
        setNo: Number(set.setNo || index + 1),
        reps: Number(set.reps),
        weightKg: Number(set.weightKg),
      })),
    })) : [],
    createdAt: existing?.createdAt ? asTimestamp(existing.createdAt) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export const repository = {
  getState() {
    return clone(state);
  },

  isAuthenticated() {
    return Boolean(activeUser && auth.currentUser?.uid === activeUser.uid);
  },

  observeAuth(callback) {
    return onAuthStateChanged(auth, async (user) => {
      try {
        if (user) {
          await loadUser(user);
          callback({ user, state: this.getState(), error: null });
        } else {
          activeUser = null;
          state = emptyState();
          callback({ user: null, state: this.getState(), error: null });
        }
      } catch (error) {
        activeUser = user || null;
        state = emptyState(user);
        callback({ user: user || null, state: this.getState(), error });
      }
    });
  },

  async signIn() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    return signInWithPopup(auth, provider);
  },

  async reauthenticate() {
    const user = auth.currentUser;
    if (!user || user.uid !== activeUser?.uid) throw new Error("登入狀態已失效，請重新登入後再試。");
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await reauthenticateWithPopup(user, provider);
  },

  async signOut() {
    await signOut(auth);
    activeUser = null;
    state = emptyState();
  },

  async completeSetup({ primaryGoal, weeklyTargetSessions }) {
    return this.updateProfile({
      primaryGoal,
      weeklyTargetSessions: Number(weeklyTargetSessions),
      setupComplete: true,
    });
  },

  async updateProfile(changes) {
    requireSignedIn();
    const allowed = {};
    for (const key of ["displayName", "primaryGoal", "weeklyTargetSessions", "timeZone", "setupComplete", "ageYears", "heightCm", "currentWeightKg", "energyFormulaCoefficient", "activityLevel"]) {
      if (key in changes) allowed[key] = changes[key];
    }
    for (const key of ["aiConsentAt", "aiNutritionConsentAt"]) {
      if (key in changes) allowed[key] = changes[key] ? asTimestamp(changes[key]) : null;
    }
    allowed.updatedAt = serverTimestamp();
    await setDoc(userRef(), allowed, { merge: true });
    state.profile = { ...state.profile, ...changes, updatedAt: nowIso() };
    return this.getState().profile;
  },

  async savePlan(input) {
    const owner = requireSignedIn();
    const existing = input.id ? state.plans.find((item) => item.id === input.id) : null;
    const id = input.id || uid();
    const data = normalizePlan(input, existing);
    await setDoc(doc(db, "users", owner, "plans", id), data, { merge: true });
    const saved = { ...input, ...data, id, scheduledAt: asIso(data.scheduledAt), createdAt: existing?.createdAt || nowIso(), updatedAt: nowIso() };
    state.plans = touchArray(state.plans, saved);
    return clone(saved);
  },

  async deletePlan(id) {
    const owner = requireSignedIn();
    const plan = state.plans.find((item) => item.id === id);
    const linkedWorkout = state.workouts.find((item) => item.planId === id);
    const batch = writeBatch(db);
    if (linkedWorkout) {
      batch.update(doc(db, "users", owner, "workouts", linkedWorkout.id), { planId: null, updatedAt: serverTimestamp() });
    }
    batch.delete(doc(db, "users", owner, "plans", id));
    await batch.commit();
    state.plans = state.plans.filter((item) => item.id !== id);
    if (linkedWorkout) state.workouts = state.workouts.map((item) => item.id === linkedWorkout.id ? { ...item, planId: null, updatedAt: nowIso() } : item);
    return plan || null;
  },

  async saveWorkout(input) {
    const owner = requireSignedIn();
    const existing = input.id ? state.workouts.find((item) => item.id === input.id) : null;
    const id = input.id || uid();
    const data = normalizeWorkout(input, existing);
    const batch = writeBatch(db);
    batch.set(doc(db, "users", owner, "workouts", id), data, { merge: true });
    if (existing?.planId && existing.planId !== data.planId) {
      const previousPlan = state.plans.find((item) => item.id === existing.planId);
      if (previousPlan?.completedWorkoutId === id) {
        batch.update(doc(db, "users", owner, "plans", existing.planId), {
          status: "planned", completedWorkoutId: null, updatedAt: serverTimestamp(),
        });
      }
    }
    if (data.planId) {
      batch.update(doc(db, "users", owner, "plans", data.planId), {
        status: "completed", completedWorkoutId: id, updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    const saved = { ...input, ...data, id, performedAt: asIso(data.performedAt), createdAt: existing?.createdAt || nowIso(), updatedAt: nowIso() };
    state.workouts = touchArray(state.workouts, saved);
    if (existing?.planId && existing.planId !== data.planId) {
      state.plans = state.plans.map((plan) => plan.id === existing.planId && plan.completedWorkoutId === id ? { ...plan, status: "planned", completedWorkoutId: null, updatedAt: nowIso() } : plan);
    }
    if (data.planId) state.plans = state.plans.map((plan) => plan.id === data.planId ? { ...plan, status: "completed", completedWorkoutId: id, updatedAt: nowIso() } : plan);
    return clone(saved);
  },

  async seedDemoWorkouts() {
    const owner = requireSignedIn();
    const weekStart = new Date();
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7) - 7);
    const examples = [
      { day: 1, title: "測試資料｜上肢", activityType: "strength", durationMin: 45, exercises: [{ name: "槓鈴臥推", sets: [{ reps: 10, weightKg: 20 }] }] },
      { day: 2, title: "測試資料｜核心", activityType: "strength", durationMin: 30, exercises: [{ name: "滑輪捲腹", sets: [{ reps: 10, weightKg: 20 }] }] },
      { day: 3, title: "測試資料｜下肢", activityType: "strength", durationMin: 60, exercises: [{ name: "深蹲", sets: [{ reps: 10, weightKg: 20 }] }] },
      { day: 5, title: "測試資料｜慢跑", activityType: "cardio", durationMin: 35, exercises: [] },
      { day: 6, title: "測試資料｜全身", activityType: "strength", durationMin: 40, exercises: [{ name: "臀推", sets: [{ reps: 10, weightKg: 20 }] }] },
    ];
    const planned = examples.map((example, index) => {
      const date = new Date(weekStart);
      date.setDate(date.getDate() + example.day);
      const id = `mw-demo-${localDate(weekStart)}-${index + 1}`;
      const input = {
        id,
        planId: null,
        activityType: example.activityType,
        title: example.title,
        performedAt: atLocalTime(date, example.day === 5 ? 7 : 18, 0),
        durationMin: example.durationMin,
        distanceKm: example.distanceKm ?? null,
        avgHeartRateBpm: example.avgHeartRateBpm ?? null,
        notes: null,
        exercises: example.exercises.map((exercise) => ({
          name: exercise.name,
          sets: exercise.sets.map((set, setIndex) => ({ setNo: setIndex + 1, ...set })),
        })),
      };
      return { id, input };
    });
    const knownIds = new Set(state.workouts.map((workout) => workout.id));
    const missing = planned.filter((item) => !knownIds.has(item.id));
    if (!missing.length) return { added: 0, weekStart: localDate(weekStart) };

    for (const item of missing) {
      try {
        await this.saveWorkout(item.input);
      } catch (cause) {
        const error = new Error(`測試紀錄「${item.input.title}」無法儲存。`, { cause });
        error.code = cause?.code;
        error.demoWorkoutTitle = item.input.title;
        throw error;
      }
    }
    return { added: missing.length, weekStart: localDate(weekStart) };
  },

  async deleteWorkout(id) {
    const owner = requireSignedIn();
    const workout = state.workouts.find((item) => item.id === id);
    const batch = writeBatch(db);
    batch.delete(doc(db, "users", owner, "workouts", id));
    if (workout?.planId) {
      batch.update(doc(db, "users", owner, "plans", workout.planId), {
        status: "planned", completedWorkoutId: null, updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    state.workouts = state.workouts.filter((item) => item.id !== id);
    if (workout?.planId) state.plans = state.plans.map((plan) => plan.id === workout.planId ? { ...plan, status: "planned", completedWorkoutId: null, updatedAt: nowIso() } : plan);
    return workout || null;
  },

  async saveMeal(input) {
    const owner = requireSignedIn();
    const existing = input.id ? state.meals.find((item) => item.id === input.id) : null;
    const id = input.id || uid();
    const data = {
      mealAt: asTimestamp(input.mealAt),
      items: (input.items || []).map((item) => ({
        name: String(item.name || "").trim(),
        portionText: String(item.portionText || "").trim(),
        caloriesKcal: Number(item.caloriesKcal),
        proteinG: Number(item.proteinG),
        carbsG: Number(item.carbsG),
        fatG: Number(item.fatG),
      })),
      totals: {
        caloriesKcal: Number(input.totals?.caloriesKcal || 0),
        proteinG: Number(input.totals?.proteinG || 0),
        carbsG: Number(input.totals?.carbsG || 0),
        fatG: Number(input.totals?.fatG || 0),
      },
      inputMethod: input.inputMethod === "photo" ? "photo" : "manual",
      confirmedAt: serverTimestamp(),
      createdAt: existing?.createdAt ? asTimestamp(existing.createdAt) : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", owner, "mealRecords", id), data, { merge: true });
    const saved = { ...data, id, mealAt: asIso(data.mealAt), confirmedAt: nowIso(), createdAt: existing?.createdAt || nowIso(), updatedAt: nowIso() };
    state.meals = touchArray(state.meals, saved);
    return clone(saved);
  },

  async deleteMeal(id) {
    const owner = requireSignedIn();
    await deleteDoc(doc(db, "users", owner, "mealRecords", id));
    state.meals = state.meals.filter((item) => item.id !== id);
  },

  async saveMealDayStatus(dateKey, complete) {
    const owner = requireSignedIn();
    const id = String(dateKey);
    const data = { dateKey: id, complete: Boolean(complete), updatedAt: serverTimestamp() };
    await setDoc(doc(db, "users", owner, "mealDayStatus", id), data);
    state.mealDayStatuses = touchArray(state.mealDayStatuses, { ...data, id, updatedAt: nowIso() });
    return clone(state.mealDayStatuses.find((item) => item.id === id));
  },

  async claimGardenDecoration(decoration) {
    const owner = requireSignedIn();
    if (state.gardenUnlocks.some((item) => item.id === decoration.id)) return false;
    const data = {
      catalogId: String(decoration.id),
      unlockSource: decoration.event ? "season_event" : "minute_milestone",
      milestoneMinutes: Math.max(0, Number(decoration.thresholdMinutes || 0)),
      unlockedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", owner, "gardenUnlocks", decoration.id), data);
    state.gardenUnlocks = touchArray(state.gardenUnlocks, { ...data, id: decoration.id, unlockedAt: nowIso() });
    return true;
  },

  async saveGardenScene(input) {
    const owner = requireSignedIn();
    const items = (input.items || []).slice(0, 30).map((item) => ({
      instanceId: String(item.instanceId || uid()),
      decorationId: String(item.decorationId || ""),
      x: Math.max(0, Math.min(1, Number(item.x) || 0)),
      y: Math.max(0, Math.min(1, Number(item.y) || 0)),
      scale: Math.max(0.6, Math.min(1.4, Number(item.scale) || 1)),
      rotation: Math.max(-45, Math.min(45, Number(item.rotation) || 0)),
      layer: ["ground", "tree", "sky"].includes(item.layer) ? item.layer : "ground",
    }));
    const data = { sceneId: "my-garden", items, updatedAt: serverTimestamp() };
    await setDoc(doc(db, "users", owner, "gardenState", "main"), data);
    state.gardenScene = { sceneId: data.sceneId, items, updatedAt: nowIso() };
    return clone(state.gardenScene);
  },

  async saveWeeklyReport(weekKey, report) {
    const owner = requireSignedIn();
    const id = String(weekKey);
    const reportRef = doc(db, "users", owner, "weeklyReports", id);
    const data = {
      weekStart: asTimestamp(report.weekStart),
      weekEnd: asTimestamp(report.weekEnd),
      activityCount: Number(report.activityCount || 0),
      totalMinutes: Number(report.totalMinutes || 0),
      avgHeartRateBpm: report.avgHeartRateBpm == null ? null : Number(report.avgHeartRateBpm),
      summary: String(report.summary || "").slice(0, 600),
      recommendation: String(report.recommendation || "").slice(0, 400),
      modelId: String(report.modelId || "unknown").slice(0, 80),
      generatedAt: serverTimestamp(),
    };
    const result = await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(reportRef);
      if (snapshot.exists()) return { created: false, report: toCache(snapshot) };
      transaction.set(reportRef, data);
      return { created: true, report: null };
    });
    const saved = result.report || toCache(await getDoc(reportRef));
    saved.weekKey = id;
    state.weeklyReports[id] = saved;
    return { created: result.created, report: clone(saved) };
  },

  async getWeeklyReport(weekKey) {
    const owner = requireSignedIn();
    const id = String(weekKey);
    const snapshot = await getDoc(doc(db, "users", owner, "weeklyReports", id));
    if (!snapshot.exists()) return null;
    const report = { ...toCache(snapshot), weekKey: id };
    state.weeklyReports[id] = report;
    return clone(report);
  },

  markReminderDismissed(planId) {
    if (!state.reminderDismissed.includes(planId)) state.reminderDismissed.push(planId);
  },

  exportData() {
    return JSON.stringify(this.getState(), null, 2);
  },

  async deleteAllData() {
    const owner = requireSignedIn();
    for (const collectionName of ["plans", "workouts", "mealRecords", "weeklyReports", "mealDayStatus", "gardenUnlocks", "gardenState"]) {
      const snapshots = await getDocs(collection(db, "users", owner, collectionName));
      for (let offset = 0; offset < snapshots.docs.length; offset += 450) {
        const batch = writeBatch(db);
        snapshots.docs.slice(offset, offset + 450).forEach((snapshot) => batch.delete(snapshot.ref));
        await batch.commit();
      }
    }
    await deleteDoc(userRef(owner));
    const user = auth.currentUser;
    if (!user || user.uid !== owner) throw new Error("無法確認目前登入帳戶；個人資料已刪除，請重新登入確認帳戶狀態。");
    await deleteUser(user);
    activeUser = null;
    state = emptyState();
  },

  async clearLocalState() {
    activeUser = null;
    state = emptyState();
  },
};
