import test from "node:test";
import assert from "node:assert/strict";
import { analyzeData, formatPeriod, periodBounds } from "../js/analytics.js";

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

function state({ workouts = [], meals = [], weeklyTargetSessions = 3, createdAt = "2026-11-30T00:00:00.000Z" } = {}) {
  return { profile: { weeklyTargetSessions, createdAt }, workouts, meals };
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

test("meal macros, timing, daily average and lifting volume use recorded values", () => {
  const data = state({
    workouts: [workout(8, { name: "槓鈴臥推", reps: 8, weightKg: 30 }), workout(9, { name: "深蹲", reps: 10, weightKg: 40 }), workout(10, { activityType: "cardio", avgHeartRateBpm: 150 })],
    meals: [meal(8, 8, 600, 30, 50, 20), meal(8, 12, 400, 20, 40, 10), meal(9, 19, 500, 25, 50, 15)],
  });
  const result = analyzeData(data, "week", 0, new Date(2026, 11, 10, 12));
  assert.equal(result.nutrition.caloriesKcal, 1500);
  assert.equal(result.mealDays, 2);
  assert.equal(result.nutrition.proteinG, 75);
  assert.equal(result.mealTiming.breakfast, 1);
  assert.equal(result.mealTiming.lunch, 1);
  assert.equal(result.mealTiming.dinner, 1);
  assert.equal(result.strengthVolume, 640);
  assert.equal(result.setCount, 2);
  assert.equal(result.repCount, 18);
  assert.equal(result.volumeByMuscle["胸"], 240);
  assert.equal(result.volumeByMuscle["腿臀"], 400);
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

test("adherence, points, tree and badges derive from sessions and goals, not calories", () => {
  const workouts = [7, 8, 9, 10, 11].map((date) => workout(date));
  const result = analyzeData(state({ workouts, weeklyTargetSessions: 3, createdAt: "2026-11-23T00:00:00.000Z" }), "week", 0, new Date(2026, 11, 13, 12));
  assert.equal(result.allWorkoutDays, 5);
  assert.equal(result.totalGoalWeeks, 1);
  assert.equal(result.points, 70);
  assert.equal(result.totalTrainingMinutes, 225);
  assert.equal(result.treeStage, "發芽");
  assert.equal(result.treeNextThresholdMinutes, 300);
  assert.equal(result.treeProgress, 69);
  assert.equal(result.streak, 0);
  assert.equal(result.badges.find((badge) => badge.name === "第一步").earned, true);
  assert.equal(result.badges.find((badge) => badge.name === "本週達標").earned, true);
  assert.equal(result.goalRate, 0);
});

test("habit tree stages depend on accumulated workout minutes, independently of points", () => {
  const workouts = [workout(8, { durationMin: 30 }), workout(9, { durationMin: 30 })];
  const lowTarget = analyzeData(state({ workouts, weeklyTargetSessions: 1 }), "week", 0, new Date(2026, 11, 10));
  const highTarget = analyzeData(state({ workouts, weeklyTargetSessions: 7 }), "week", 0, new Date(2026, 11, 10));
  assert.equal(lowTarget.points, 40);
  assert.equal(highTarget.points, 20);
  assert.equal(lowTarget.totalTrainingMinutes, 60);
  assert.equal(lowTarget.treeStage, "發芽");
  assert.equal(lowTarget.treeStage, highTarget.treeStage);
  assert.equal(lowTarget.treeNextThresholdMinutes, 300);
  assert.equal(lowTarget.treeProgress, 0);

  const mature = analyzeData(state({ workouts: [workout(8, { durationMin: 1800 })] }), "week", 0, new Date(2026, 11, 10));
  assert.equal(mature.treeStage, "成樹");
  assert.equal(mature.treeProgress, 100);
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
