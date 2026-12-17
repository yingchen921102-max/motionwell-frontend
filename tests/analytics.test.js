import test from "node:test";
import assert from "node:assert/strict";
import { analyzeData, buildNutritionAISummary, calculateEnergyProfile, formatPeriod, periodBounds, summarizeNutrition } from "../js/analytics.js";

function meal(date, hour, calories, protein = 20, carbs = 30, fat = 10) {
  return {
    id: `meal-${date}`,
    mealAt: new Date(2026, 11, date, hour).toISOString(),
    totals: { caloriesKcal: calories, proteinG: protein, carbsG: carbs, fatG: fat },
  };
}

function workout(date, { name = "槓鈴臥推", reps = 10, weightKg = 20, durationMin = 45, activityType = "strength", avgHeartRateBpm = null } = {}) {
  return {
    id: `workout-${date}-${name}`,
    performedAt: new Date(2026, 11, date, 18).toISOString(),
    activityType,
    durationMin,
    avgHeartRateBpm,
    title: activityType === "cardio" ? "慢跑" : "上肢訓練",
    exercises: activityType === "strength" ? [{ name, sets: [{ reps, weightKg }] }] : [],
  };
}

function state({ workouts = [], meals = [], mealDayStatuses = [], weeklyTargetSessions = 3, createdAt = "2026-11-30T00:00:00.000Z" } = {}) {
  return { profile: { weeklyTargetSessions, createdAt }, workouts, meals, mealDayStatuses };
}

test("week, month, and year periods produce correct boundaries and labels", () => {
  const now = new Date(2026, 11, 10, 12);
  const week = periodBounds("week", 0, now);
  const month = periodBounds("month", 0, now);
  const year = periodBounds("year", -1, now);
  assert.equal(formatPeriod(week), "12/7 – 12/13");
  assert.equal(month.start.getDate(), 1);
  assert.equal(month.end.getMonth(), 0);
  assert.equal(formatPeriod(month), "2026 年 12 月");
  assert.equal(formatPeriod(year), "2025 年");
});

test("meal nutrition totals and lifting volume use recorded values without time-of-day analysis", () => {
  const data = state({
    workouts: [workout(8, { name: "槓鈴臥推", reps: 8, weightKg: 30 }), workout(9, { name: "深蹲", reps: 10, weightKg: 40 }), workout(10, { activityType: "cardio", avgHeartRateBpm: 150 })],
    meals: [meal(8, 8, 600, 30, 50, 20), meal(8, 12, 400, 20, 40, 10), meal(9, 19, 500, 25, 50, 15)],
  });
  const result = analyzeData(data, "week", 0, new Date(2026, 11, 10, 12));
  assert.equal(result.nutrition.caloriesKcal, 1500);
  assert.equal(result.mealDays, 2);
  assert.equal(result.nutrition.proteinG, 75);
  assert.equal("mealTiming" in result, false);
  assert.equal(result.strengthVolume, 640);
  assert.equal(result.setCount, 2);
  assert.equal(result.repCount, 18);
  assert.equal(result.volumeByMuscle["胸"], 240);
  assert.equal(result.volumeByMuscle["腿臀"], 400);
  assert.ok(Math.abs(result.volumeByDetailedMuscle["胸大肌"] - 148.8) < 1e-8);
  assert.ok(Math.abs(result.volumeByDetailedMuscle["股四頭肌"] - 220) < 1e-8);
  assert.equal(result.volumeByDetailedMuscle["股二頭肌"], 40);
  assert.equal(result.cardioAvgHeartRateBpm, 150);
  assert.equal(result.cardioMinutes, 45);
  assert.equal("caloriesBurned" in result, false);
});

test("meal versus same-day lifting correlation is withheld until five paired days", () => {
  const sparse = analyzeData(state({ workouts: [workout(8)], meals: [meal(8, 12, 500)] }), "week", 0, new Date(2026, 11, 10));
  assert.equal(sparse.dailyMealWorkoutCorrelation, null);
  assert.equal(sparse.pairedDays, 1);

  const workouts = [];
  const meals = [];
  for (let day = 7; day <= 11; day += 1) {
    const volume = day - 6;
    workouts.push(workout(day, { reps: 10, weightKg: volume * 10 }));
    meals.push(meal(day, 12, volume * 500));
  }
  const paired = analyzeData(state({ workouts, meals }), "week", 0, new Date(2026, 11, 12));
  assert.equal(paired.pairedDays, 5);
  assert.ok(Math.abs(paired.dailyMealWorkoutCorrelation - 1) < 1e-12);
});

test("adherence, minute-based tree and badges derive from sessions, not calories", () => {
  const workouts = [7, 8, 9, 10, 11].map((date) => workout(date));
  const result = analyzeData(state({ workouts, weeklyTargetSessions: 3, createdAt: "2026-11-23T00:00:00.000Z" }), "week", 0, new Date(2026, 11, 13, 12));
  assert.equal(result.allWorkoutDays, 5);
  assert.equal("points" in result, false);
  assert.equal(result.totalTrainingMinutes, 225);
  assert.equal(result.treeStage, "發芽");
  assert.equal(result.treeNextThresholdMinutes, 300);
  assert.equal(result.treeProgress, 69);
  assert.equal(result.streak, 0);
  assert.equal(result.badges.find((badge) => badge.name === "第一步").earned, true);
  assert.equal(result.badges.find((badge) => badge.name === "本週達標").earned, true);
  assert.equal(result.goalRate, 0);
});

test("habit tree stages depend on accumulated workout minutes", () => {
  const workouts = [workout(8, { durationMin: 30 }), workout(9, { durationMin: 30 })];
  const result = analyzeData(state({ workouts }), "week", 0, new Date(2026, 11, 10));
  assert.equal(result.totalTrainingMinutes, 60);
  assert.equal(result.treeStage, "發芽");
  assert.equal(result.treeNextThresholdMinutes, 300);
  assert.equal(result.treeProgress, 0);

  const mature = analyzeData(state({ workouts: [workout(8, { durationMin: 1800 })] }), "week", 0, new Date(2026, 11, 10));
  assert.equal(mature.treeStage, "開花結果");
  assert.equal(mature.treeProgress, 100);
});

test("BMR and TDEE use the selected coefficient and activity factor", () => {
  const energy = calculateEnergyProfile({ ageYears: 30, heightCm: 165, currentWeightKg: 60, energyFormulaCoefficient: "female", activityLevel: "moderate" });
  assert.equal(energy.bmrKcal, 1320);
  assert.equal(energy.tdeeKcal, 2046);
  assert.equal(calculateEnergyProfile({ ageYears: 30 }).missing, true);
});

test("nutrition judgment only uses user-confirmed complete days", () => {
  const meals = [7, 8, 9, 10, 11].map((day) => meal(day, 12, 1800, 90, 210, 50));
  const statuses = [7, 8, 9, 10, 11].map((day) => ({ dateKey: `2026-12-${String(day).padStart(2, "0")}`, complete: true }));
  const data = state({
    meals,
    mealDayStatuses: statuses,
    workouts: [workout(7, { durationMin: 45 }), workout(9, { durationMin: 50 })],
  });
  data.profile = { ...data.profile, ageYears: 30, heightCm: 165, currentWeightKg: 60, energyFormulaCoefficient: "female", activityLevel: "moderate" };
  const summary = summarizeNutrition(data, "week", 0, new Date(2026, 11, 12));
  assert.equal(summary.completeDayCount, 5);
  assert.equal(summary.averageCompleteKcal, 1800);
  assert.equal(summary.comparison, "below_reference");
  assert.equal(summary.trainingMinutes, 95);
  const payload = buildNutritionAISummary(summary, "week");
  assert.equal(payload.completeDays, 5);
  assert.equal(payload.tdeeKcal, 2046);

  const incomplete = summarizeNutrition(state({ meals }), "week", 0, new Date(2026, 11, 12));
  assert.equal(incomplete.comparison, "insufficient");
  assert.equal(incomplete.averageCompleteKcal, null);
});

test("a seven-day run earns the streak badge and current streak", () => {
  const workouts = Array.from({ length: 7 }, (_, index) => workout(7 + index));
  const result = analyzeData(state({ workouts }), "week", 0, new Date(2026, 11, 13, 20));
  assert.equal(result.streak, 7);
  assert.equal(result.badges.find((badge) => badge.name === "七日連續").earned, true);
});

test("maintenance rate is unavailable before a full week has elapsed", () => {
  const result = analyzeData(state({ createdAt: "2026-12-07T00:00:00.000Z" }), "week", 0, new Date(2026, 11, 10));
  assert.equal(result.goalRate, null);
});
