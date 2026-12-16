import { aiModel } from "./firebase-client.js?v=20261216-2";

export class FirebaseAIError extends Error {
  constructor(message, code = "FIREBASE_AI_ERROR") {
    super(message);
    this.name = "FirebaseAIError";
    this.code = code;
  }
}

function requireAI() {
  if (!aiModel) {
    throw new FirebaseAIError("AI 尚未完成 Firebase App Check 設定；請先手動輸入，或稍後再試。", "APP_CHECK_NOT_CONFIGURED");
  }
}

function parseJsonResponse(text) {
  const cleaned = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new FirebaseAIError("AI 回覆格式無法辨識，請重試或改用手動輸入。", "INVALID_AI_RESPONSE");
  }
}

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] || "");
    reader.onerror = () => reject(new FirebaseAIError("讀取餐點照片失敗，請重新選擇。", "IMAGE_READ_FAILED"));
    reader.readAsDataURL(file);
  });
}

const nutritionPrompt = `你是營養資料整理助手。請根據使用者提供的餐點照片估算可辨認的餐點與份量，回覆繁體中文且只輸出 JSON，不提供醫療或減重診斷。若無法判斷請保守估計並在 note 說明不確定性。JSON 格式：{"mealName":"餐點名稱","portionText":"份量文字","caloriesKcal":0,"proteinG":0,"carbsG":0,"fatG":0,"note":"估算提醒"}。數值必須是非負數。`;

export const firebaseAI = {
  async analyzeMealPhoto(file) {
    requireAI();
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new FirebaseAIError("請選擇 JPG、PNG 或 WebP 圖片。", "INVALID_IMAGE");
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new FirebaseAIError("圖片需小於 8 MB，請縮小圖片或改用手動輸入。", "IMAGE_TOO_LARGE");
    }
    const encoded = await toBase64(file);
    const result = await aiModel.generateContent([
      { text: nutritionPrompt },
      { inlineData: { data: encoded, mimeType: file.type } },
    ]);
    const parsed = parseJsonResponse(result.response.text());
    const numeric = ["caloriesKcal", "proteinG", "carbsG", "fatG"];
    if (typeof parsed.mealName !== "string" || typeof parsed.portionText !== "string" || numeric.some((key) => !Number.isFinite(Number(parsed[key])) || Number(parsed[key]) < 0)) {
      throw new FirebaseAIError("AI 回覆缺少可用的營養資料，請重試或改用手動輸入。", "INVALID_AI_RESPONSE");
    }
    return {
      name: parsed.mealName.slice(0, 80),
      mealName: parsed.mealName.slice(0, 80),
      portionText: parsed.portionText.slice(0, 80),
      caloriesKcal: Math.round(Number(parsed.caloriesKcal)),
      proteinG: Math.round(Number(parsed.proteinG)),
      carbsG: Math.round(Number(parsed.carbsG)),
      fatG: Math.round(Number(parsed.fatG)),
      estimated: true,
      note: String(parsed.note || "AI 估算結果，請依實際餐點確認。").slice(0, 240),
    };
  },

  async generateWeeklyReview(summary, goalLabel) {
    requireAI();
    const safeSummary = {
      activityCount: Number(summary.activityCount || 0),
      totalMinutes: Number(summary.totalMinutes || 0),
      avgHeartRateBpm: summary.avgHeartRateBpm == null ? null : Number(summary.avgHeartRateBpm),
      strengthSessions: Number(summary.strengthSessions || 0),
      cardioMinutes: Number(summary.cardioMinutes || 0),
      currentWeekVolumeKgReps: Number(summary.currentWeekVolumeKgReps || 0),
      previousWeekVolumeKgReps: Number(summary.previousWeekVolumeKgReps || 0),
      volumeChangePercent: summary.volumeChangePercent == null ? null : Number(summary.volumeChangePercent),
      setCount: Number(summary.setCount || 0),
      topMuscleGroups: Array.isArray(summary.topMuscleGroups) ? summary.topMuscleGroups.slice(0, 5).map((value) => String(value).slice(0, 50)) : [],
      recordedCardioAverageHeartRateBpm: summary.recordedCardioAverageHeartRateBpm == null ? null : Number(summary.recordedCardioAverageHeartRateBpm),
      cardioHeartRateCoveragePercent: Number(summary.cardioHeartRateCoveragePercent || 0),
      weekProgressDays: Math.max(1, Math.min(7, Number(summary.weekProgressDays || 7))),
      isCurrentWeekInProgress: Boolean(summary.isCurrentWeekInProgress),
      goal: String(goalLabel || "養成習慣").slice(0, 40),
    };
    const prompt = `請用繁體中文撰寫一週運動回顧，僅使用以下運動摘要，勿推測健康狀況、診斷疾病或提供醫療建議。重量×次數總和只可稱為訓練量，不可推斷實際體能或最大肌力；資料不足時請直說。若 isCurrentWeekInProgress 為 true，本週數字尚未涵蓋完整七天，不得與上週完整週總量直接比較。不要建議大幅增加訓練量，也不要使用心率區間或消耗熱量（沒有取樣/來源）。資料：${JSON.stringify(safeSummary)}。只輸出 JSON：{"summary":"一至兩句回顧，可比較本週與上週運動次數或訓練量","recommendation":"一項溫和、可執行的下週建議，可參考主要肌群與訓練量變化"}。建議不可自動修改運動計畫。`;
    const result = await aiModel.generateContent(prompt);
    const parsed = parseJsonResponse(result.response.text());
    if (typeof parsed.summary !== "string" || typeof parsed.recommendation !== "string") {
      throw new FirebaseAIError("AI 回覆格式不完整，請重試。", "INVALID_AI_RESPONSE");
    }
    return {
      summary: parsed.summary.slice(0, 600),
      recommendation: parsed.recommendation.slice(0, 400),
      modelId: "gemini-3.8-flash",
      generatedAt: new Date().toISOString(),
    };
  },

  async generateNutritionSummary(input) {
    requireAI();
    const safe = {
      period: input.period === "day" ? "day" : "week",
      completeDays: Math.max(0, Math.min(7, Number(input.completeDays || 0))),
      requiredCompleteDays: Math.max(1, Math.min(7, Number(input.requiredCompleteDays || 1))),
      totals: {
        caloriesKcal: Math.max(0, Number(input.totals?.caloriesKcal || 0)),
        proteinG: Math.max(0, Number(input.totals?.proteinG || 0)),
        carbsG: Math.max(0, Number(input.totals?.carbsG || 0)),
        fatG: Math.max(0, Number(input.totals?.fatG || 0)),
      },
      bmrKcal: input.bmrKcal == null ? null : Number(input.bmrKcal),
      tdeeKcal: input.tdeeKcal == null ? null : Number(input.tdeeKcal),
      averageIntakeKcalOnCompleteDays: input.averageIntakeKcalOnCompleteDays == null ? null : Number(input.averageIntakeKcalOnCompleteDays),
      intakeComparison: ["below_reference", "near_reference", "above_reference"].includes(input.intakeComparison) ? input.intakeComparison : "insufficient",
      trainingMinutes: Math.max(0, Number(input.trainingMinutes || 0)),
      strengthVolumeKgReps: Math.max(0, Number(input.strengthVolumeKgReps || 0)),
    };
    const prompt = `你是健康習慣摘要助手。用繁體中文對使用者的${safe.period === "day" ? "今日" : "本週"}資料寫 2 至 4 句摘要。只描述提供的營養總量及訓練情境。BMR/TDEE 是估算值，不能診斷或保證攝取足以支撐訓練；若完整飲食記錄天數少於所需、沒有 TDEE 或 intakeComparison 為 insufficient，必須明確說「資料不足，尚不能判斷」，並說明缺少什麼。若 intakeComparison 是 below_reference，只能說記錄攝取低於估算需求參考範圍，不可下醫療結論或要求減重／增重。不要推測未提供的資料，不要給極端飲食或訓練建議。資料：${JSON.stringify(safe)}。只輸出摘要文字，不要 JSON。`;
    const result = await aiModel.generateContent(prompt);
    const summary = String(result.response.text() || "").trim();
    if (!summary) throw new FirebaseAIError("AI 沒有產生可用摘要，請稍後重試。", "EMPTY_NUTRITION_SUMMARY");
    return { summary: summary.slice(0, 800), modelId: "gemini-3.8-flash", generatedAt: new Date().toISOString() };
  },
};
