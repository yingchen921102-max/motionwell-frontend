const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockAIError extends Error {
  constructor(message, code = "MOCK_AI_ERROR") {
    super(message);
    this.name = "MockAIError";
    this.code = code;
  }
}

/** Local stand-in for Firebase AI Logic. No image or health record leaves this browser. */
export const mockAI = {
  async analyzeMealPhoto(file) {
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new MockAIError("請選擇 JPG、PNG 或 WebP 圖片。", "INVALID_IMAGE");
    if (file.size > 8 * 1024 * 1024) throw new MockAIError("圖片需小於 8 MB，請縮小圖片或改用手動輸入。", "IMAGE_TOO_LARGE");
    await wait(850);
    return {
      mealName: "餐點辨識結果（請確認）",
      portionText: "約 1 份",
      caloriesKcal: 620,
      proteinG: 34,
      carbsG: 68,
      fatG: 22,
      estimated: true,
      note: "這是模擬辨識值，請依實際餐點與份量調整。",
    };
  },
  async generateWeeklyReview(summary, goalLabel) {
    await wait(700);
    const goal = goalLabel || "養成習慣";
    const activityText = summary.activityCount
      ? `本週完成 ${summary.activityCount} 次運動、共 ${summary.totalMinutes} 分鐘。`
      : "本週還沒有完成運動紀錄，新的開始可以從一次短訓練做起。";
    const heartText = summary.avgHeartRateBpm
      ? `已記錄運動的平均心率約 ${summary.avgHeartRateBpm} bpm。`
      : "若想回顧運動強度，可在訓練紀錄中手動填寫平均心率。";
    let recommendation;
    if (goal === "提升肌力") recommendation = summary.strengthSessions < 2
      ? "下週先安排 2 次可持續完成的肌力訓練，並在相同動作下比較組數與重量。"
      : "下週維持目前肌力訓練節奏，挑選 1 個動作記錄重量或次數的漸進變化。";
    else if (goal === "提升心肺") recommendation = summary.cardioMinutes < 90
      ? "下週可把有氧分散到 2 至 3 天，每次以舒服且能持續的時間開始。"
      : "下週維持有氧頻率，選擇一次記錄心率，方便回顧相近訓練下的變化。";
    else recommendation = summary.activityCount < 3
      ? "下週先選 2 至 3 個容易執行的時段放進計畫，優先維持穩定頻率。"
      : "下週延續已建立的運動節奏，保留至少一天彈性休息並持續記錄。";
    return {
      summary: `${activityText}目標方向是「${goal}」。${heartText}`,
      recommendation,
      modelId: "mock-weekly-v1",
      generatedAt: new Date().toISOString(),
    };
  },
};
