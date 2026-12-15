import test from "node:test";
import assert from "node:assert/strict";
import {
  getWeekView, inWeek, localDateKey, mealTotals, summarizeWeek, totalWorkoutSets,
} from "../js/logic.js";
import { mockAI, MockAIError } from "../js/mock-ai.js";

const monday = new Date(2026, 11, 7, 12, 0, 0);
const sampleState = {
  profile: { weeklyTargetSessions: 4 },
  plans: [
    { id: "p1", scheduledAt: new Date(2026, 11, 8, 18).toISOString(), status: "completed" },
    { id: "p2", scheduledAt: new Date(2026, 11, 13, 9).toISOString(), status: "planned" },
  ],
  workouts: [
    { id: "w1", performedAt: new Date(2026, 11, 8, 18).toISOString(), activityType: "strength", durationMin: 45, avgHeartRateBpm: 120, exercises: [{ sets: [{}, {}, {}] }] },
    { id: "w2", performedAt: new Date(2026, 11, 10, 7).toISOString(), activityType: "cardio", durationMin: 30, avgHeartRateBpm: 150, distanceKm: 4 },
  ],
  meals: [],
  weeklyReports: {},
};

test("week calculation starts Monday and includes Sunday", () => {
  const week = getWeekView(0, monday);
  assert.equal(week.startKey, "2026-12-07");
  assert.equal(week.endKey, "2026-12-13");
  assert.equal(week.days.length, 7);
  assert.equal(inWeek(new Date(2026, 11, 13, 23, 59), week), true);
  assert.equal(inWeek(new Date(2026, 11, 14, 0, 0), week), false);
});

test("weekly summary totals workouts, minutes and available heart rates", () => {
  const summary = summarizeWeek(sampleState, getWeekView(0, monday));
  assert.equal(summary.activityCount, 2);
  assert.equal(summary.totalMinutes, 75);
  assert.equal(summary.avgHeartRateBpm, 135);
  assert.equal(summary.strengthSessions, 1);
  assert.equal(summary.cardioMinutes, 30);
  assert.equal(summary.days.find((day) => day.key === "2026-12-10").minutes, 30);
});

test("five demo workouts produce the expected weekly trend bars and summary", () => {
  const dates = [1, 2, 3, 5, 6].map((day) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + day);
    return date;
  });
  const workouts = [45, 30, 60, 35, 40].map((durationMin, index) => ({
    id: `demo-${index + 1}`,
    activityType: index === 3 ? "cardio" : "strength",
    performedAt: dates[index].toISOString(),
    durationMin,
    avgHeartRateBpm: [126, 118, 138, 151, 132][index],
  }));
  const summary = summarizeWeek({ profile: { weeklyTargetSessions: 4 }, plans: [], workouts }, getWeekView(0, monday));
  assert.equal(summary.activityCount, 5);
  assert.equal(summary.totalMinutes, 210);
  assert.equal(summary.avgHeartRateBpm, 133);
  assert.equal(summary.cardioMinutes, 35);
  assert.equal(summary.strengthSessions, 4);
  assert.deepEqual(summary.days.map((day) => day.minutes), [0, 45, 30, 60, 0, 35, 40]);
});

test("strength-set and meal nutrition totals are calculated", () => {
  const workout = { exercises: [{ sets: [{}, {}] }, { sets: [{}] }] };
  assert.equal(totalWorkoutSets(workout), 3);
  assert.deepEqual(mealTotals({ items: [
    { caloriesKcal: 200, proteinG: 12, carbsG: 20, fatG: 5 },
    { caloriesKcal: 120, proteinG: 8, carbsG: 10, fatG: 4 },
  ] }), { caloriesKcal: 320, proteinG: 20, carbsG: 30, fatG: 9 });
  assert.equal(localDateKey(new Date(2026, 11, 11, 12)), "2026-12-11");
});

test("mock meal analysis requires an image and rejects oversized images", async () => {
  await assert.rejects(() => mockAI.analyzeMealPhoto(null), MockAIError);
  await assert.rejects(() => mockAI.analyzeMealPhoto({ type: "image/gif", size: 1024 }), /JPG、PNG 或 WebP/);
  await assert.rejects(() => mockAI.analyzeMealPhoto({ type: "image/jpeg", size: 9 * 1024 * 1024 }), /小於 8 MB/);
});

test("weekly AI mock returns one recommendation and excludes meal content", async () => {
  const result = await mockAI.generateWeeklyReview({ activityCount: 2, totalMinutes: 75, avgHeartRateBpm: 135, strengthSessions: 1, cardioMinutes: 30 }, "養成習慣");
  assert.equal(typeof result.summary, "string");
  assert.equal(typeof result.recommendation, "string");
  assert.equal(result.summary.includes("kcal"), false);
  assert.equal(result.modelId, "mock-weekly-v1");
});
