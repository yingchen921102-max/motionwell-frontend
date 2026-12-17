import { repository, localDate, atLocalTime } from "./repository.js?v=20261217-2";
import { firebaseAI } from "./firebase-ai.js?v=20261217-2";
import { analyzeData, buildNutritionAISummary, buildWeeklyAIContext, calculateEnergyProfile, formatPeriod, summarizeNutrition } from "./analytics.js?v=20261217-2";
import { GARDEN_DECORATIONS, GARDEN_EVENTS, getDecorationStatus, getGardenEventStatus, getHabitTreeProgress, placeDecoration } from "./garden.js?v=20261217-2";
import {
  ACTIVITY_LABELS, GOALS, STATUS_LABELS, WEEKDAY_NAMES, compareWeeks, formatDate, formatLongDate,
  formatNumber, formatTime, formatWeekRange, getGreeting, getTodayPlans, getWeekView, localDateKey,
  mealTotals, plansForWeek, startOfWeek, summarizeWeek, totalWorkoutSets, workoutsForWeek,
} from "./logic.js?v=20261217-2";

const root = document.querySelector("#app");
const toastRegion = document.querySelector("#toast-region");
const VALID_PAGES = new Set(["home", "plans", "records", "meals", "reports", "settings"]);
function pageFromHash() {
  const page = window.location.hash.replace(/^#/, "");
  return VALID_PAGES.has(page) ? page : "home";
}
let currentPage = pageFromHash();
let plansView = "week";
let plansPeriodOffset = 0;
let reportWeekOffset = 0;
let reportPeriod = "week";
let reportPeriodOffset = 0;
let nutritionSummaryPeriod = "day";
let nutritionAiBusy = false;
let nutritionAiResult = null;
let selectedGardenDecorationId = null;
let gardenDraggedAt = 0;
let gardenDrag = null;
let recordFilter = "all";
let recordQuery = "";
let modalState = null;
let pendingMealFile = null;
let pendingMealUrl = null;
let aiBusy = false;
let reminderTimer = null;
let authReady = false;
let authLoadError = null;

const CUSTOM_CHOICE = "__custom__";
const TRAINING_TITLE_CHOICES = ["上肢", "下肢", "全身", "核心", "有氧"];
const EXERCISE_GROUPS = {
  "胸部": ["槓鈴臥推", "啞鈴臥推", "上斜啞鈴臥推", "胸推機", "滑輪夾胸"],
  "背部": ["高位下拉", "坐姿划船", "槓鈴划船", "輔助引體向上", "單臂啞鈴划船"],
  "肩部": ["肩推機", "啞鈴肩推", "側平舉", "面拉"],
  "腿臀": ["深蹲", "腿推機", "羅馬尼亞硬舉", "臀推", "腿彎舉", "腿伸展", "小腿抬升", "弓箭步"],
  "手臂": ["二頭彎舉", "錘式彎舉", "三頭下壓", "頭上三頭伸展"],
  "核心": ["平板支撐", "捲腹", "滑輪捲腹", "懸垂抬膝"],
};
const EXERCISE_CHOICES = new Set(Object.values(EXERCISE_GROUPS).flat());

const iconPaths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  meal: '<path d="M3 11h18M5 11a7 7 0 0 1 14 0M5 11v1a7 7 0 0 0 14 0v-1M7 17h10M9 20h6"/>',
  chart: '<path d="M4 19V5M4 19h17M8 15l3-4 3 2 5-7"/><circle cx="8" cy="15" r="1"/><circle cx="11" cy="11" r="1"/><circle cx="14" cy="13" r="1"/><circle cx="19" cy="6" r="1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.1 1.8-1.7 2.9-2.1-.5a8 8 0 0 1-1.8 1l-.7 2h-3.4l-.7-2a8 8 0 0 1-1.8-1l-2.1.5-1.7-2.9 1.1-1.8a8 8 0 0 1 0-2.1l-1.1-1.8 1.7-2.9 2.1.5a8 8 0 0 1 1.8-1l.7-2h3.4l.7 2a8 8 0 0 1 1.8 1l2.1-.5 1.7 2.9-1.1 1.8a8 8 0 0 1 0 2.1Z" transform="translate(-1 -1) scale(.96)"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  upload: '<path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2"/>',
  edit: '<path d="m15 5 4 4M4 20l4.2-.8L19 8.4 15.6 5 4.8 15.8 4 20Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2m3 0-.8 14H5.8L5 6m4 4v6m6-6v6"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  dumbbell: '<path d="m6.5 6.5 11 11M4 9l5-5M15 20l5-5M2.5 11.5l2-2M9.5 4.5l2-2M12.5 21.5l2-2M19.5 14.5l2-2"/>',
  run: '<path d="m13 5 2 2 3 1M8 13l3-3 3 2 2 4M5 19l4-5M13 21l-1-4M8 5h.01"/><circle cx="9" cy="4" r="2"/>',
  heart: '<path d="M20.8 8.7c0 5.2-8.8 10.3-8.8 10.3S3.2 13.9 3.2 8.7a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z"/>',
  spark: '<path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  download: '<path d="M12 3v12m0 0 5-5m-5 5-5-5M4 17v3h16v-3"/>',
  logout: '<path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
};

function icon(name, className = "") {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] ?? iconPaths.spark}</svg>`;
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function initials(name = "A") {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
}

function showToast(title, message = "", tone = "success", duration = 3400) {
  const node = document.createElement("div");
  node.className = `toast ${tone}`;
  node.innerHTML = `<div>${icon(tone === "error" ? "info" : tone === "success" ? "check" : "spark")}</div><div><strong>${esc(title)}</strong><span>${esc(message)}</span></div>`;
  toastRegion.append(node);
  window.setTimeout(() => node.remove(), duration);
}

function friendlyError(error, fallback = "目前無法完成這項操作，請稍後再試。") {
  const code = String(error?.code || "").toLowerCase();
  if (code.includes("permission-denied")) return "目前無法讀取或儲存資料，請重新整理頁面後再試。";
  if (code.includes("unauthenticated") || code.startsWith("auth/")) return "登入狀態可能已過期，請重新登入後再試。";
  if (code.includes("network") || code.includes("unavailable") || code.includes("deadline-exceeded")) return "網路連線不穩，請確認連線後再試。";
  return fallback;
}

function button(label, action, opts = {}) {
  const type = opts.type ?? "btn";
  const iconHTML = opts.icon ? icon(opts.icon) : "";
  return `<button class="${type} ${opts.className ?? ""}" type="button" data-action="${action}" ${opts.attrs ?? ""}>${iconHTML}${esc(label)}</button>`;
}

function navItems() {
  return [
    ["home", "首頁", "home"],
    ["plans", "運動計畫", "calendar"],
    ["records", "訓練紀錄", "activity"],
    ["meals", "餐點分析", "meal"],
    ["reports", "每週回顧", "chart"],
  ];
}

function renderLogin() {
  return `<main class="login-page">
    <section class="login-art">
      <div class="login-brand"><span class="brand-mark">${icon("activity")}</span><span><span class="brand-title">MotionWell</span><span class="brand-subtitle" style="display:block">Move with meaning</span></span></div>
      <div class="login-copy"><div class="eyebrow">YOUR PERSONAL WELLNESS SPACE</div><h1>讓每一次<br>運動，都看得見。</h1><p>把訓練、飲食與每週進步收進同一個地方，慢慢走出屬於自己的節奏。</p><div class="login-quote">「進步不必很快，只要每一步都記得。」</div></div>
      <div class="login-foot">個人運動管理 · 以 Google 帳戶登入</div>
    </section>
    <section class="login-panel"><div class="login-card"><div class="eyebrow">WELCOME BACK</div><h2>登入 MotionWell</h2><p>使用 Google 帳戶開始管理你的運動日常。</p><button class="google-button" type="button" data-action="login"><span class="google-g">G</span>以 Google 帳戶繼續</button><div class="login-disclaimer">${icon("info")}<span>登入後，你的運動、餐點與目標資料會保存在此帳戶。</span></div><div class="login-footer">使用 AI 分析前會先說明資料用途，並由你決定是否同意。</div></div></section>
  </main>`;
}

function renderOnboarding(state) {
  const goal = state.profile.primaryGoal || "habit";
  const target = state.profile.weeklyTargetSessions || 4;
  const goalCards = Object.entries(GOALS).map(([key, item]) => `<label class="goal-choice"><input type="radio" name="primaryGoal" value="${key}" ${goal === key ? "checked" : ""}><span class="goal-choice-icon">${icon(key === "habit" ? "calendar" : key === "strength" ? "dumbbell" : "heart")}</span><strong>${esc(item.label)}</strong><small>${esc(item.description)}</small></label>`).join("");
  const targetOptions = [1, 2, 3, 4, 5, 6, 7].map((value) => `<label class="radio-option"><input type="radio" name="weeklyTargetSessions" value="${value}" ${Number(target) === value ? "checked" : ""}>每週 ${value} 次</label>`).join("");
  return `<main class="onboarding-wrap"><form class="onboarding-card" id="setup-form"><div class="progress-line"><span></span></div><div class="eyebrow">A GOOD START</div><h1>先設定你的運動方向</h1><p>從最想照顧的目標開始。你可以隨時在設定中調整。</p><div class="field"><label>目前最想達成的目標</label><div class="goal-choices">${goalCards}</div></div><div class="field"><label>每週希望運動幾次</label><div class="radio-row">${targetOptions}</div><span class="field-hint">這是你的每週參考目標，不是硬性要求。</span></div><div class="onboarding-actions"><span class="tiny">日期與時間依台灣時區顯示</span><button class="btn btn-primary" type="submit">開始使用 ${icon("chevron")}</button></div></form></main>`;
}

function renderSidebar(state) {
  const completed = summarizeWeek(state, getWeekView()).activityCount;
  const target = Number(state.profile.weeklyTargetSessions || 4);
  const percent = Math.min(100, Math.round((completed / target) * 100));
  const links = navItems().map(([page, label, symbol]) => `<button class="nav-link ${currentPage === page ? "active" : ""}" data-route="${page}" type="button">${icon(symbol)}<span>${label}</span></button>`).join("");
  return `<aside class="sidebar"><div class="brand"><span class="brand-mark">${icon("activity")}</span><span><span class="brand-title">MotionWell</span><span class="brand-subtitle" style="display:block">Move with meaning</span></span></div><div class="nav-caption">你的健康空間</div><nav class="nav-list" aria-label="主要導覽">${links}<button class="nav-link ${currentPage === "settings" ? "active" : ""}" data-route="settings" type="button">${icon("settings")}<span>帳號與設定</span></button></nav><div class="sidebar-spacer"></div><div class="sidebar-goal"><div class="sidebar-goal-top"><span>本週運動目標</span><span>${percent}%</span></div><div class="sidebar-goal-title">${completed} / ${target} 次完成</div><p>${completed >= target ? "本週目標已達成，做得很好。" : `再完成 ${target - completed} 次，達成這週的目標。`}</p><div class="goal-mini-track"><span style="width:${percent}%"></span></div></div><div class="sidebar-profile"><span class="avatar">${esc(initials(state.profile.displayName))}</span><span class="profile-copy"><span class="profile-name">${esc(state.profile.displayName)}</span><span class="profile-email">${esc(state.profile.email)}</span></span><button class="icon-button" data-route="settings" title="帳號與設定" aria-label="帳號與設定">${icon("settings")}</button></div></aside>`;
}

function renderMobileNav() {
  const mobileItems = [["home", "首頁", "home"], ["plans", "計畫", "calendar"], ["records", "紀錄", "activity"], ["meals", "餐點", "meal"], ["reports", "回顧", "chart"]];
  return `<nav class="mobile-nav" aria-label="手機版導覽">${mobileItems.map(([page, label, symbol]) => `<button type="button" data-route="${page}" class="${currentPage === page ? "active" : ""}">${icon(symbol)}<span>${label}</span></button>`).join("")}</nav>`;
}

function renderTopbar() {
  const labels = { home: "首頁", plans: "運動計畫", records: "訓練紀錄", meals: "餐點分析", reports: "每週回顧", settings: "帳號與設定" };
  return `<header class="topbar"><div class="breadcrumb">MotionWell <span aria-hidden="true">/</span> <strong>${labels[currentPage] || "首頁"}</strong></div><div class="top-actions"><span class="today-chip">${icon("calendar")}${formatLongDate(new Date())}</span><span class="top-divider"></span><button class="icon-button" type="button" data-route="settings" aria-label="開啟帳號與設定" title="帳號與設定"><span class="avatar" style="width:32px;height:32px">${esc(initials(repository.getState().profile.displayName))}</span></button></div></header>`;
}

function renderPage(state) {
  switch (currentPage) {
    case "plans": return renderPlans(state);
    case "records": return renderRecords(state);
    case "meals": return renderMeals(state);
    case "reports": return renderReports(state);
    case "settings": return renderSettings(state);
    default: return renderHome(state);
  }
}

function renderShell(state) {
  return `<div class="app-shell">${renderSidebar(state)}<div class="main-column">${renderTopbar()}<main class="content-wrap ${currentPage === "reports" ? "reports-page" : ""}">${renderPage(state)}</main></div>${renderMobileNav()}${modalState ? renderModal(state) : ""}</div>`;
}

function renderHome(state) {
  const week = getWeekView();
  const stats = compareWeeks(state, week);
  const target = Number(state.profile.weeklyTargetSessions || 4);
  const progress = Math.min(100, Math.round((stats.current.activityCount / target) * 100));
  const remaining = Math.max(0, target - stats.current.activityCount);
  const firstName = state.profile.displayName.split(/\s+/)[0] || "朋友";
  const todayPlans = getTodayPlans(state.plans);
  const latestWorkouts = workoutsForWeek(state.workouts, week).slice(0, 3);
  const weekdayBars = stats.current.days.map((day, index) => {
    const max = Math.max(50, ...stats.current.days.map((item) => item.minutes));
    const height = day.minutes ? Math.max(14, Math.round((day.minutes / max) * 84)) : 6;
    const isToday = day.key === localDateKey(new Date());
    return `<div class="bar-day"><span class="bar-value">${day.minutes ? day.minutes : ""}</span><div class="bar ${day.minutes ? "active" : ""} ${isToday ? "today" : ""}" style="height:${height}px" title="${day.minutes} 分鐘"></div><label>${WEEKDAY_NAMES[index].replace("週", "")}</label></div>`;
  }).join("");
  const planCards = todayPlans.length ? todayPlans.map((plan) => `<article class="today-plan"><span class="plan-symbol ${plan.activityType === "cardio" ? "orange" : ""}">${icon(plan.activityType === "cardio" ? "run" : "dumbbell")}</span><div class="plan-main"><span class="tag">${plan.status === "completed" ? "今日已完成" : plan.activityType === "cardio" ? "今日有氧" : "今日訓練"}</span><h3>${esc(plan.title)}</h3><div class="plan-meta"><span>${icon("clock")}${formatTime(plan.scheduledAt)}</span><span>約 ${plan.plannedDurationMin || "—"} 分鐘</span></div></div><div class="plan-actions">${plan.status === "planned" ? `<button class="btn btn-small btn-primary" data-action="complete-plan" data-id="${plan.id}" type="button">完成並記錄</button>` : `<span class="tag">已完成</span>`}</div></article>`).join("") : `<div class="empty-state" style="min-height:140px"><div><span class="empty-state-icon">${icon("calendar")}</span><h3>今天沒有安排訓練</h3><p>留一點彈性給自己，也可以先規劃下一次運動。</p>${button("新增本週計畫", "new-plan", { className: "btn-small btn-soft", icon: "plus" })}</div></div>`;
  const recentList = latestWorkouts.length ? `<div class="list-stack">${latestWorkouts.map((item) => `<div class="list-row"><span class="plan-symbol ${item.activityType === "cardio" ? "orange" : ""}" style="width:38px;height:38px">${icon(item.activityType === "cardio" ? "run" : "dumbbell")}</span><div class="list-row-body"><p class="list-row-title">${esc(item.title)}</p><div class="list-row-meta">${formatDate(item.performedAt)} · ${ACTIVITY_LABELS[item.activityType]} · ${item.durationMin} 分鐘</div></div><span class="list-row-end">${item.avgHeartRateBpm ? `${item.avgHeartRateBpm} 次/分鐘` : ""}</span></div>`).join("")}</div>` : emptyState("目前還沒有訓練紀錄", "記下第一次運動，開始看見自己的變化。", "activity", "new-workout", "新增運動");
  return `<div class="welcome-row"><div><div class="eyebrow">YOUR WEEK, IN MOTION</div><h1>${getGreeting()}，${esc(firstName)}</h1><p class="welcome-note">把今天的節奏，留給更好的自己。</p></div><button class="icon-button" type="button" data-route="settings" aria-label="帳號與設定"><span class="avatar" style="width:48px;height:48px;font-size:15px">${esc(initials(state.profile.displayName))}</span></button></div>
    <div class="home-grid"><section class="home-main">
      <section class="target-card"><div><div class="target-kicker">本週運動目標</div><div class="target-value"><strong>${stats.current.activityCount}</strong><span>/ ${target} 次</span></div><p class="target-caption">${remaining ? `再完成 ${remaining} 次，達成本週目標。` : "本週目標已達成，做得很好。"}</p></div><div class="target-side"><div class="ring" style="--progress:${progress}%"><span>${progress}%</span></div><div class="ring-label">目標進度</div></div></section>
      <section class="card card-pad"><div class="section-title"><div><h2>今天的安排</h2><p>${formatDate(new Date(), { month: "long", day: "numeric", weekday: "long" })}</p></div><button class="inline-link" data-route="plans" type="button">查看計畫 ${icon("chevron")}</button></div><div class="list-stack">${planCards}</div></section>
      <section class="card chart-card"><div class="chart-head"><div><div class="section-title" style="margin-bottom:0"><div><h2>本週活動</h2><p>每週運動分鐘數</p></div></div><div class="chart-metric"><strong>${stats.current.totalMinutes}</strong><span>分鐘</span></div></div><div class="trend">${stats.difference >= 0 ? "↗" : "↘"} ${stats.difference >= 0 ? "+" : ""}${stats.difference} 分鐘</div></div><div class="bars">${weekdayBars}</div></section>
      <div class="quick-actions"><button class="quick-card" type="button" data-action="new-workout">${`<span class="plan-symbol">${icon("plus")}</span>`}<span><strong>快速記錄運動</strong><small>完成後，記下今天的訓練</small></span>${icon("chevron")}</button><button class="quick-card" type="button" data-action="new-meal">${`<span class="plan-symbol orange">${icon("meal")}</span>`}<span><strong>記錄一餐</strong><small>拍照估算或手動輸入</small></span>${icon("chevron")}</button></div>
    </section><aside class="home-aside">
      <section class="card card-pad"><div class="section-title"><div><h2>本週摘要</h2><p>${formatWeekRange(week)}</p></div><span class="tag">目標 ${target} 次</span></div><div class="stat-tiles"><div class="stat-tile"><div class="stat-label">運動次數</div><div class="stat-number">${stats.current.activityCount}<small>次</small></div></div><div class="stat-tile"><div class="stat-label">運動時間</div><div class="stat-number">${stats.current.totalMinutes}<small>分鐘</small></div></div><div class="stat-tile"><div class="stat-label">平均心率</div><div class="stat-number">${stats.current.avgHeartRateBpm ?? "—"}<small>${stats.current.avgHeartRateBpm ? "次/分鐘" : ""}</small></div></div></div></section>
      <section class="card card-pad"><div class="section-title"><div><h2>最近訓練</h2><p>持續記錄，你會看見改變</p></div><button class="inline-link" data-route="records" type="button">全部 ${icon("chevron")}</button></div>${recentList}</section>
      <div class="disclaimer">${icon("info")}<span>心率為手動紀錄資訊；運動管理不取代醫療建議。</span></div>
    </aside></div>`;
}

function renderPlans(state) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let rangeLabel = "";
  let plans = [];
  let calendarMarkup = "";
  const countForDate = (dateKey) => state.plans.filter((plan) => localDateKey(plan.scheduledAt) === dateKey && plan.status !== "cancelled").length;
  const dateTile = (date, extraClass = "") => {
    const key = localDateKey(date);
    const count = countForDate(key);
    return `<button class="weekday date-select month-day ${key === localDateKey(today) ? "today" : ""} ${extraClass}" type="button" data-action="plan-on-date" data-date="${key}" aria-label="在 ${key} 新增運動計畫"><span class="weekday-date">${date.getDate()}</span><span class="weekday-count">${count ? `${count} 項` : "＋ 安排"}</span></button>`;
  };

  if (plansView === "day") {
    const date = new Date(today);
    date.setDate(date.getDate() + plansPeriodOffset);
    const dateKey = localDateKey(date);
    plans = state.plans.filter((plan) => localDateKey(plan.scheduledAt) === dateKey).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    rangeLabel = plansPeriodOffset === 0 ? `今天 · ${formatDate(date, { month: "long", day: "numeric", weekday: "long" })}` : formatDate(date, { month: "long", day: "numeric", weekday: "long" });
    const hours = new Set([6, 8, 10, 12, 14, 16, 18, 20, 22]);
    plans.forEach((plan) => hours.add(Math.floor(new Date(plan.scheduledAt).getHours() / 2) * 2));
    const agenda = [...hours].sort((a, b) => a - b).map((hour) => {
      const slotPlans = plans.filter((plan) => Math.floor(new Date(plan.scheduledAt).getHours() / 2) * 2 === hour);
      const events = slotPlans.map((plan) => {
        const statusTag = plan.status === "completed" ? "tag" : plan.status === "skipped" ? "tag gray" : plan.status === "cancelled" ? "tag red" : "tag blue";
        return `<article class="day-agenda-event"><div class="day-agenda-copy"><div><strong>${esc(plan.title)}</strong> <span class="${statusTag}">${STATUS_LABELS[plan.status] || STATUS_LABELS.planned}</span></div><small>${formatTime(plan.scheduledAt)} · ${ACTIVITY_LABELS[plan.activityType]} · ${plan.plannedDurationMin || "—"} 分鐘</small></div><div class="day-agenda-actions">${plan.status === "planned" ? `<button class="icon-button" type="button" data-action="complete-plan" data-id="${plan.id}" title="完成並記錄" aria-label="完成並記錄">${icon("check")}</button>` : ""}<button class="icon-button" type="button" data-action="edit-plan" data-id="${plan.id}" title="編輯計畫" aria-label="編輯計畫">${icon("edit")}</button><button class="icon-button" type="button" data-action="delete-plan" data-id="${plan.id}" title="刪除計畫" aria-label="刪除計畫">${icon("trash")}</button></div></article>`;
      }).join("");
      const time = `${String(hour).padStart(2, "0")}:00`;
      return `<div class="day-agenda-slot"><time>${time}</time><div class="day-agenda-slot-content">${events || button("＋ 安排活動", "plan-at-time", { className: "day-slot-add", attrs: `data-date="${dateKey}" data-time="${time}"` })}</div></div>`;
    }).join("");
    calendarMarkup = `<div class="day-board"><div class="day-board-heading"><div><span class="eyebrow">DAILY SCHEDULE</span><h3>${rangeLabel}</h3><p>${plans.filter((plan) => plan.status !== "cancelled").length} 項安排 · 點選空白時段即可新增計畫</p></div>${button("新增當日計畫", "plan-on-date", { className: "btn-small btn-soft", attrs: `data-date="${dateKey}"` })}</div><div class="day-agenda">${agenda}</div></div>`;
  } else if (plansView === "week") {
    const week = getWeekView(plansPeriodOffset, today);
    plans = plansForWeek(state.plans, week);
    rangeLabel = formatWeekRange(week);
    const weekdayTiles = week.days.map((day) => {
      const count = countForDate(day.key);
      return `<button class="weekday date-select ${day.key === localDateKey(today) ? "today" : ""}" type="button" data-action="plan-on-date" data-date="${day.key}" aria-label="在 ${day.key} 新增運動計畫"><span class="weekday-name">${day.dayName}</span><span class="weekday-date">${day.dayNumber}</span><span class="weekday-count">${count ? `${count} 項安排` : "＋ 安排"}</span></button>`;
    }).join("");
    calendarMarkup = `<div class="weekdays">${weekdayTiles}</div>`;
  } else {
    const monthStart = new Date(today.getFullYear(), today.getMonth() + plansPeriodOffset, 1);
    const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
    const gridStart = startOfWeek(monthStart);
    const daysInMonth = Math.round((monthEnd - monthStart) / 86_400_000);
    const dayOffset = (monthStart.getDay() + 6) % 7;
    const cellCount = Math.ceil((dayOffset + daysInMonth) / 7) * 7;
    rangeLabel = formatDate(monthStart, { year: "numeric", month: "long" });
    plans = state.plans.filter((plan) => new Date(plan.scheduledAt) >= monthStart && new Date(plan.scheduledAt) < monthEnd).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    const headings = WEEKDAY_NAMES.map((name) => `<div class="calendar-weekday">${name}</div>`).join("");
    const monthTiles = Array.from({ length: cellCount }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(date.getDate() + index);
      return dateTile(date, date.getMonth() === monthStart.getMonth() ? "" : "month-day-outside");
    }).join("");
    calendarMarkup = `<div class="calendar-month-headings">${headings}</div><div class="calendar-month-grid">${monthTiles}</div>`;
  }

  const planRows = plans.length ? `<div class="plan-list">${plans.map((plan) => {
    const date = new Date(plan.scheduledAt);
    const statusTag = plan.status === "completed" ? "tag" : plan.status === "skipped" ? "tag gray" : plan.status === "cancelled" ? "tag red" : "tag blue";
    return `<article class="plan-row"><div class="plan-date-block"><strong>${plansView === "month" ? `${date.getMonth() + 1}月${date.getDate()}日` : `${date.getDate()} 日`}</strong><span>${WEEKDAY_NAMES[(date.getDay() + 6) % 7]} · ${formatTime(plan.scheduledAt)}</span></div><div class="plan-row-content"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h3 class="plan-row-title">${esc(plan.title)}</h3><span class="${statusTag}">${STATUS_LABELS[plan.status] || STATUS_LABELS.planned}</span></div><div class="plan-row-meta"><span>${ACTIVITY_LABELS[plan.activityType]}</span><span>${plan.plannedDurationMin || "—"} 分鐘</span><span>提醒 ${plan.reminderEnabled ? "開啟" : "關閉"}</span></div></div><div class="plan-row-actions">${plan.status === "planned" ? `<button class="icon-button" type="button" data-action="complete-plan" data-id="${plan.id}" title="完成並記錄" aria-label="完成並記錄">${icon("check")}</button>` : ""}<button class="icon-button" type="button" data-action="edit-plan" data-id="${plan.id}" title="編輯計畫" aria-label="編輯計畫">${icon("edit")}</button><button class="icon-button" type="button" data-action="delete-plan" data-id="${plan.id}" title="刪除計畫" aria-label="刪除計畫">${icon("trash")}</button></div></article>`;
  }).join("")}</div>` : plansView === "day" ? `<div class="calendar-no-plans">這一天還沒有計畫，選擇上方時段即可安排。</div>` : emptyState(`這${plansView === "week" ? "週" : "個月"}還沒有計畫`, "安排一次容易完成的活動，讓運動融入日常。", "calendar");
  const viewButtons = [["day", "日"], ["week", "週"], ["month", "月"]].map(([view, label]) => `<button type="button" class="period-tab ${plansView === view ? "active" : ""}" data-action="plans-view" data-view="${view}" aria-pressed="${plansView === view}">${label}</button>`).join("");
  return `<div class="page-head"><div><div class="eyebrow">MAKE ROOM FOR MOVEMENT</div><h1>運動計畫</h1><p class="page-subtitle">由你安排適合的時間，提醒只會在網站開啟期間顯示。</p></div><div class="head-actions">${button("新增計畫", "new-plan", { className: "btn-primary", icon: "plus" })}</div></div>
    <section class="card card-pad plans-calendar-card"><div class="plans-calendar-toolbar"><div class="period-tabs" role="group" aria-label="日曆顯示方式">${viewButtons}</div><div class="week-toolbar"><button class="icon-button" type="button" data-action="plans-period-prev" aria-label="前一${plansView === "day" ? "日" : plansView === "week" ? "週" : "月"}">${icon("left")}</button><strong class="week-label">${rangeLabel}</strong><button class="icon-button" type="button" data-action="plans-period-next" aria-label="下一${plansView === "day" ? "日" : plansView === "week" ? "週" : "月"}">${icon("right")}</button>${plansPeriodOffset !== 0 ? button("回到今天", "plans-period-today", { className: "btn-small" }) : ""}</div></div><div class="calendar-board">${calendarMarkup}</div></section>
    ${plansView === "day" ? "" : `<section class="card card-pad plans-period-list"><div class="section-title"><div><h2>${plansView === "week" ? "本週" : "本月"}安排</h2><p>${plans.length} 項計畫</p></div><span class="tag">提醒僅限網站開啟時</span></div>${planRows}</section>`}`;
}

function renderRecords(state) {
  const week = getWeekView();
  const summary = summarizeWeek(state, week);
  const items = [...state.workouts].sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt));
  return `<div class="page-head"><div><div class="eyebrow">TRAINING HISTORY</div><h1>訓練紀錄</h1><p class="page-subtitle">把每一次訓練的時間、組數、距離與心率留存下來。</p></div><div class="head-actions">${button("新增運動紀錄", "new-workout", { className: "btn-primary", icon: "plus" })}</div></div>
    <div class="grid grid-3" style="margin-bottom:18px"><div class="card card-pad"><div class="stat-label">本週運動次數</div><div class="stat-number">${summary.activityCount}<small>次</small></div></div><div class="card card-pad"><div class="stat-label">本週訓練時間</div><div class="stat-number">${summary.totalMinutes}<small>分鐘</small></div></div><div class="card card-pad"><div class="stat-label">本週平均心率</div><div class="stat-number">${summary.avgHeartRateBpm ?? "—"}<small>${summary.avgHeartRateBpm ? "次/分鐘" : ""}</small></div></div></div>
    <section class="card card-pad"><div class="section-title"><div><h2>所有紀錄</h2><p>心率為選填的手動輸入資料。</p></div><span class="tag gray">${items.length} 筆紀錄</span></div><div class="filter-row"><button class="filter-chip ${recordFilter === "all" ? "active" : ""}" data-filter="all" type="button">全部</button><button class="filter-chip ${recordFilter === "strength" ? "active" : ""}" data-filter="strength" type="button">重訓</button><button class="filter-chip ${recordFilter === "cardio" ? "active" : ""}" data-filter="cardio" type="button">有氧</button><label class="searchbox">${icon("search")}<input type="search" id="record-search" placeholder="搜尋訓練名稱" value="${esc(recordQuery)}" aria-label="搜尋訓練名稱"></label></div><div id="records-grid">${renderRecordCards(items)}</div></section>`;
}

function renderRecordCards(items) {
  const filtered = items.filter((item) => (recordFilter === "all" || item.activityType === recordFilter) && item.title.toLowerCase().includes(recordQuery.trim().toLowerCase()));
  if (!filtered.length) return emptyState("找不到訓練紀錄", recordQuery || recordFilter !== "all" ? "試試其他搜尋文字或紀錄類型。" : "新增第一筆訓練，開始累積自己的變化。", "activity", "new-workout", "新增運動紀錄");
  return `<div class="grid grid-2">${filtered.map((workout) => {
    const details = workout.activityType === "strength" ? `${workout.exercises?.length || 0} 個動作 · ${totalWorkoutSets(workout)} 組` : `${workout.distanceKm ? `${workout.distanceKm} km · ` : ""}${workout.durationMin} 分鐘`;
    return `<article class="card record-card"><div class="record-top"><span class="plan-symbol ${workout.activityType === "cardio" ? "orange" : ""}">${icon(workout.activityType === "cardio" ? "run" : "dumbbell")}</span><div class="record-body"><h3>${esc(workout.title)}</h3><p>${formatLongDate(workout.performedAt)} · ${ACTIVITY_LABELS[workout.activityType]}</p></div><span class="tag">${workout.activityType === "strength" ? "重訓" : "有氧"}</span></div><div class="record-stats"><span>訓練內容<strong>${details}</strong></span><span>平均心率<strong>${workout.avgHeartRateBpm ? `${workout.avgHeartRateBpm} 次/分鐘` : "未記錄"}</strong></span></div>${workout.notes ? `<p class="tiny" style="margin:11px 0 0">${esc(workout.notes)}</p>` : ""}<div class="record-card-actions"><button class="btn btn-small btn-quiet" data-action="edit-workout" data-id="${workout.id}" type="button">${icon("edit")}編輯</button><button class="btn btn-small btn-quiet" data-action="delete-workout" data-id="${workout.id}" type="button">${icon("trash")}刪除</button></div></article>`;
  }).join("")}</div>`;
}

function renderMeals(state) {
  const week = getWeekView();
  const meals = state.meals.slice().sort((a, b) => new Date(b.mealAt) - new Date(a.mealAt));
  const weeklyMeals = meals.filter((meal) => meal.mealAt && localDateKey(meal.mealAt) >= week.startKey && localDateKey(meal.mealAt) <= week.endKey);
  const totalKcal = weeklyMeals.reduce((sum, meal) => sum + Number(meal.totals?.caloriesKcal ?? mealTotals(meal).caloriesKcal), 0);
  const uploadCard = `<section class="card card-pad"><div class="section-title"><div><h2>新增餐點</h2><p>照片只有在你同意並啟動辨識後才會傳送；原圖不會保存。</p></div><span class="tag orange">AI 估算</span></div><div class="upload-zone" id="upload-zone"><div><span class="upload-zone-icon">${icon("upload")}</span><h3>選擇一張餐點照片</h3><p>JPG、PNG 或 WebP，最大 8 MB。辨識結果為估算值，儲存前可自行確認與修改。</p><input class="hidden" id="meal-file" type="file" accept="image/png,image/jpeg,image/webp"><button class="btn btn-primary btn-small" type="button" data-action="choose-meal-photo">${icon("upload")}選擇照片</button></div></div><div class="divider" style="margin:17px 0"></div><button class="btn btn-block" type="button" data-action="manual-meal">${icon("plus")}手動輸入餐點</button></section>`;
  const savedMeals = meals.length ? `<div class="list-stack">${meals.map((meal) => `<div class="meal-record"><div><p class="meal-record-name">${esc(meal.items?.map((item) => item.name).join("、") || "餐點紀錄")}</p><div class="meal-record-meta">${formatLongDate(meal.mealAt)} · ${meal.inputMethod === "photo" ? "照片估算後確認" : "手動輸入"} · ${meal.items?.[0]?.portionText ? esc(meal.items[0].portionText) : ""}</div></div><div style="display:flex;align-items:center;gap:7px"><span class="meal-record-cal">${meal.totals?.caloriesKcal ?? mealTotals(meal).caloriesKcal} kcal</span><button class="icon-button" data-action="delete-meal" data-id="${meal.id}" type="button" aria-label="刪除餐點">${icon("trash")}</button></div></div>`).join("")}</div>` : emptyState("尚無餐點紀錄", "手動記錄，或同意後使用 AI 照片估算並於儲存前確認。", "meal", "manual-meal", "手動新增");
  return `<div class="page-head"><div><div class="eyebrow">AWARE EATING</div><h1>餐點分析</h1><p class="page-subtitle">透過照片取得營養估算，再由你確認、修正並儲存。</p></div><div class="head-actions">${button("手動輸入", "manual-meal", { className: "btn-primary", icon: "plus" })}</div></div><div class="meal-grid"><div class="home-main">${uploadCard}<section class="card card-pad"><div class="section-title"><div><h2>最近餐點</h2><p>只保留確認後的營養資料，不保留原圖。</p></div><span class="tag gray">${meals.length} 筆</span></div>${savedMeals}</section></div><aside class="home-aside"><section class="card card-pad"><div class="section-title"><div><h2>本週飲食紀錄</h2><p>${formatWeekRange(week)}</p></div><span class="tag orange">估算值</span></div><div class="stat-tiles"><div class="stat-tile"><div class="stat-label">記錄餐點</div><div class="stat-number">${weeklyMeals.length}<small>餐</small></div></div><div class="stat-tile"><div class="stat-label">估算總熱量</div><div class="stat-number">${formatNumber(totalKcal)}<small>kcal</small></div></div><div class="stat-tile"><div class="stat-label">平均每餐</div><div class="stat-number">${weeklyMeals.length ? formatNumber(Math.round(totalKcal / weeklyMeals.length)) : "—"}<small>${weeklyMeals.length ? "kcal" : ""}</small></div></div></div></section><div class="disclaimer">${icon("info")}<span>熱量與營養素為 AI 估算值，僅供參考；照片確認或離開流程後會清除。</span></div></aside></div>`;
}

function renderGardenWidget(state, analytics) {
  const progress = getHabitTreeProgress(analytics.totalTrainingMinutes);
  const unlockedIds = state.gardenUnlocks.map((item) => item.id || item.catalogId);
  const decorations = getDecorationStatus(analytics.totalTrainingMinutes, unlockedIds, state);
  const foliage = Array.from({ length: 8 + progress.stageIndex * 7 }, (_, index) => {
    const angle = index * 2.4;
    const radius = 14 + (index % 4) * 7;
    return `<i class="habit-leaf" style="--leaf-x:${Math.round(50 + Math.cos(angle) * radius)}%;--leaf-y:${Math.round(42 + Math.sin(angle) * radius * .7)}%"></i>`;
  }).join("");
  const objects = (state.gardenScene?.items || []).map((item) => {
    const decoration = GARDEN_DECORATIONS.find((entry) => entry.id === item.decorationId);
    return decoration ? `<button class="garden-scene-item" type="button" data-action="remove-garden-item" data-id="${esc(item.instanceId)}" data-garden-item="${esc(item.instanceId)}" style="left:${item.x * 100}%;top:${item.y * 100}%" aria-label="${esc(decoration.name)}，拖曳移動；點擊移除">${decoration.symbol}</button>` : "";
  }).join("");
  const eventRows = Object.entries(GARDEN_EVENTS).map(([eventId, event]) => {
    const status = getGardenEventStatus(state, eventId);
    const lunarDaysComplete = eventId === "lunar-new-year" && status.activeDays >= 3;
    const progressLabel = status.eligible
      ? lunarDaysComplete && status.progressMinutes < status.requiredMinutes
        ? `已完成任務 · ${status.activeDays} 個運動日`
        : `已完成任務 · 累積 ${status.progressMinutes} 分鐘`
      : `活動中 · 累積 ${status.progressMinutes} / ${status.requiredMinutes} 分鐘`;
    return `<div class="garden-event ${status.active ? "event-active" : ""}"><strong>${esc(event.name)}限定</strong><small>${status.active ? progressLabel : `開放期間：${esc(event.window)}`} · ${esc(event.mission)}</small></div>`;
  }).join("");
  const catalog = decorations.map((item) => {
    const owned = item.unlocked;
    const active = item.available && !owned;
    const action = owned
      ? button(selectedGardenDecorationId === item.id ? "選取中" : "佈置", "select-decoration", { className: "btn-small btn-soft", attrs: `data-id="${item.id}"` })
      : active ? button("解鎖", "claim-decoration", { className: "btn-small btn-primary", attrs: `data-id="${item.id}"` })
        : `<small class="decoration-locked">${item.event ? "節日任務限定" : `還差 ${item.remainingMinutes} 分鐘`}</small>`;
    return `<div class="decoration-row"><span class="decoration-symbol">${item.symbol}</span><span class="decoration-info"><strong>${esc(item.name)}</strong><small>${item.event ? "節日限定" : `${item.thresholdMinutes} 運動分鐘`} · ${esc(item.rarity)}</small></span>${action}</div>`;
  }).join("");
  return `<section id="habit-garden" class="card garden-feature"><div class="garden-heading"><div><div class="eyebrow">GROW AT YOUR OWN PACE</div><h2>你的習慣花園</h2><p>每一分鐘運動都讓樹木漸漸茂盛；裝飾解鎖不會扣除累積時間。</p></div><div class="garden-total"><strong>${analytics.totalTrainingMinutes.toLocaleString()}</strong><span>累積運動分鐘</span></div></div><div class="garden-layout"><div class="garden-scene-wrap"><div class="garden-scene" id="garden-canvas" data-action="place-garden"><div class="garden-sun"></div><div class="garden-hill hill-back"></div><div class="garden-hill hill-front"></div><div class="garden-ground"></div><div class="habit-tree stage-${progress.stageIndex}"><span class="tree-seed" aria-hidden="true">${progress.stageIndex === 0 ? "🌰" : ""}</span><span class="tree-sprout" aria-hidden="true">${progress.stageIndex === 1 ? "🌱" : ""}</span><div class="tree-crown">${foliage}<span class="tree-fruit">✿</span></div><div class="tree-trunk"></div><div class="tree-roots"></div></div>${objects}<div class="garden-stage-caption"><strong>${esc(progress.stage.name)}</strong><span>${progress.nextStage ? `${progress.minutes} / ${progress.nextStage.thresholdMinutes} 分鐘 · 下一階段 ${progress.nextStage.name}` : "已達最終階段"}</span></div><span class="garden-placement-hint">${selectedGardenDecorationId ? "點擊花園空地放置已選裝飾" : "選擇下方裝飾，再點擊畫面佈置"}</span></div><div class="garden-scene-actions"><span>已擺放 ${state.gardenScene?.items?.length || 0} 件 · 拖曳物件調整位置</span>${button("下載花園圖", "download-garden", { className: "btn-small btn-soft", icon: "download" })}</div></div><div class="garden-side"><div class="tree-progress-card"><div class="tree-progress-heading"><strong>成長階段</strong><strong>${progress.progress}%</strong></div><div class="tree-progress-track" role="progressbar" aria-label="習慣樹成長進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.progress}"><span style="width:${progress.progress}%"></span></div><div class="tree-stage-list">${["種子", "發芽", "幼樹", "枝葉茂密", "開花結果"].map((name, index) => `<span class="${index <= progress.stageIndex ? "stage-reached" : ""}">${index <= progress.stageIndex ? "●" : "○"} ${name}</span>`).join("")}</div><small>成長只依累積運動分鐘計算；無每日連續要求。</small></div><div class="garden-events">${eventRows}</div><div class="decoration-heading"><strong>花園裝飾</strong><span>${decorations.filter((item) => item.unlocked).length} / ${decorations.length} 已解鎖</span></div><div class="decoration-list">${catalog}</div></div></div></section>`;
}

function renderMuscleBodyMap(analytics) {
  const volumes = analytics.volumeByDetailedMuscle || {};
  const maxVolume = Math.max(1, ...Object.values(volumes).map(Number));
  const level = (name) => {
    const value = Number(volumes[name] || 0);
    return value ? Math.max(1, Math.ceil(value / maxVolume * 4)) : 0;
  };
  const zone = (name, shapes) => `<g class="muscle-zone level-${level(name)}" aria-label="${name}"><title>${name}</title>${shapes}</g>`;
  const bodyBase = `<circle class="figure-base" cx="120" cy="34" r="22"/><path class="figure-base" d="M108 57h24l2 12q13 2 25 12l17 5 20 36-17 12-15-23-5 69-7 22-4 24 5 47-7 98-16 4-9-91-5-5-5 5-9 91-16-4-7-98 5-47-4-24-7-22-5-69-15 23-17-12 20-36 17-5q12-10 25-12l2-12Z"/><path class="figure-detail" d="M120 77v102M97 204q23 10 46 0M99 283l8 3m34-3-8 3"/>`;
  const frontZones = [
    ["前三角肌", `<ellipse cx="79" cy="91" rx="15" ry="18"/><ellipse cx="161" cy="91" rx="15" ry="18"/>`],
    ["胸大肌", `<path d="M91 91q13-8 27 1l-2 27q-15 3-27-11Z"/><path d="M149 91q-13-8-27 1l2 27q15 3 27-11Z"/>`],
    ["肱二頭肌", `<path d="M68 113q8 1 13 8l-4 18q-5 8-10 6l-5-23Z"/><path d="M172 113q-8 1-13 8l4 18q5 8 10 6l5-23Z"/>`],
    ["前臂", `<path d="M65 151l11 2-5 36-9 9-7-29Z"/><path d="M175 151l-11 2 5 36 9 9 7-29Z"/>`],
    ["腹直肌", `<path d="M108 124h11v16h-11zM121 124h11v16h-11zM108 144h11v16h-11zM121 144h11v16h-11zM108 164h11v15h-11zM121 164h11v15h-11z"/>`],
    ["腹外斜肌", `<path d="M91 123q8 0 15 8v40l-13-8-7-24Z"/><path d="M149 123q-8 0-15 8v40l13-8 7-24Z"/>`],
    ["股四頭肌", `<path d="M88 210q8 2 17 1l-3 29q-8 7-14 6l-7-22Z"/><path d="M106 211q6 2 12 0l-2 37-8 8-6-9Z"/><path d="M119 211q5 1 9-1l8 35-9 12-8-9Z"/><path d="M137 211q8 1 15-2l8 16-7 22q-7 1-14-6Z"/><path d="M93 252q6-1 12-7l4 36-9 14-10-7Z"/><path d="M131 253l10-13q7 4 13 4l-3 35-10 16-9-14Z"/>`],
    ["脛前肌", `<path d="M96 294l13-8-3 57-9 28-8-3Z"/><path d="M131 286l13 8 7 74-8 3-9-28Z"/>`],
  ];
  const backZones = [
    ["後三角肌", `<ellipse cx="79" cy="91" rx="15" ry="18"/><ellipse cx="161" cy="91" rx="15" ry="18"/>`],
    ["斜方肌", `<path d="M104 76h32l22 15-25 17-13 21-13-21-25-17Z"/>`],
    ["背闊肌", `<path d="M96 113l20 4 2 57-17 11-12-35Z"/><path d="M144 113l-20 4-2 57 17 11 12-35Z"/>`],
    ["肱三頭肌", `<path d="M68 114q9 0 14 8l-5 30-11-2-5-24Z"/><path d="M172 114q-9 0-14 8l5 30 11-2 5-24Z"/>`],
    ["前臂", `<path d="M65 151l11 2-5 36-9 9-7-29Z"/><path d="M175 151l-11 2 5 36 9 9 7-29Z"/>`],
    ["豎脊肌", `<path d="M115 126h4v54h-4zM121 126h4v54h-4z"/>`],
    ["臀大肌", `<path d="M94 184q11-9 25 0l-1 30q-8 5-16 6l-12-17Z"/><path d="M146 184q-11-9-25 0l1 30q8 5 16 6l12-17Z"/>`],
    ["股二頭肌", `<path d="M94 220q11 4 22 2l-3 48q-6 11-15 17l-8-39Z"/><path d="M146 220q-11 4-22 2l3 48q6 11 15 17l8-39Z"/>`],
    ["腓腸肌", `<path d="M96 294q7-7 14 0l-3 48-8 29-8-3Z"/><path d="M130 294q7-7 14 0l5 74-8 3-8-29Z"/>`],
  ];
  const svg = (side, label, regions) => `<svg viewBox="0 0 240 440" role="img" aria-label="人體${label}細部肌群圖"><title>人體${label}肌群</title>${bodyBase}${regions.map(([name, shapes]) => zone(name, shapes)).join("")}</svg>`;
  const front = svg("front", "正面", frontZones);
  const back = svg("back", "背面", backZones);
  const detailNames = [...new Set([...frontZones, ...backZones].map(([name]) => name).concat("中三角肌"))];
  const activeMuscles = detailNames.filter((name) => Number(volumes[name] || 0) > 0).sort((a, b) => volumes[b] - volumes[a]);
  const legend = activeMuscles.length
    ? activeMuscles.map((name) => `<div class="muscle-legend-row"><span class="muscle-swatch level-${level(name)}"></span><span>${name}</span><strong>${Math.round(volumes[name]).toLocaleString()} <small>kg·次</small></strong></div>`).join("")
    : `<p class="muscle-map-empty">這段期間還沒有可分析的重訓資料。記錄動作、組數、次數與重量後，圖上會標示主要受訓肌群。</p>`;
  return `<div class="muscle-map"><div class="muscle-figures"><figure class="muscle-figure"><figcaption><strong>FRONT</strong><span>正面</span></figcaption>${front}</figure><figure class="muscle-figure"><figcaption><strong>BACK</strong><span>背面</span></figcaption>${back}</figure></div><div class="muscle-legend"><div class="muscle-legend-title"><strong>細部肌群</strong><span>橘紅深淺代表推估訓練量</span></div>${legend}<small class="muscle-map-note">大腿正面以股四頭肌不同肌束呈現，背面標出股二頭肌；訓練量依動作名稱估算，供個人回顧參考。</small></div></div>`;
}
function renderReports(state) {
  const week = getWeekView(reportWeekOffset);
  const report = state.weeklyReports[week.key];
  const analytics = analyzeData(state, reportPeriod, reportPeriodOffset);
  const target = Number(state.profile.weeklyTargetSessions || 4);
  const demoDataMode = new URLSearchParams(window.location.search).get("demoData") === "1";
  const demoWeekStart = new Date(week.start);
  if (reportWeekOffset === 0) demoWeekStart.setDate(demoWeekStart.getDate() - 7);
  const demoPrefix = `mw-demo-${localDateKey(demoWeekStart)}-`;
  const demoDataCount = state.workouts.filter((workout) => workout.id.startsWith(demoPrefix)).length;
  const periodLabel = formatPeriod(analytics.bounds);
  const periodAction = demoDataMode && reportWeekOffset >= -1
    ? demoDataCount >= 5 ? `<span class="tag blue">已加入 ${demoDataCount} 筆示範紀錄</span>` : button(demoDataCount ? `補上示範紀錄（目前 ${demoDataCount} 筆）` : "加入示範紀錄", "seed-demo-workouts", { className: "btn-primary", icon: "activity" })
    : "";
  const macroRows = [
    ["蛋白質", analytics.nutrition.proteinG, "g", analytics.macroShares?.protein, "macro-protein"],
    ["碳水", analytics.nutrition.carbsG, "g", analytics.macroShares?.carbs, "macro-carbs"],
    ["脂肪", analytics.nutrition.fatG, "g", analytics.macroShares?.fat, "macro-fat"],
  ].map(([label, value, unit, share, tone]) => `<div class="analysis-macro-row"><div><strong>${label}</strong><span>${Math.round(value)} ${unit}</span></div><div class="analysis-track"><span class="${tone}" style="width:${share ?? 0}%"></span></div><small>${share == null ? "—" : `${share}% 熱量占比`}</small></div>`).join("");
  const muscleEntries = Object.entries(analytics.volumeByMuscle).sort((a, b) => b[1] - a[1]);
  const muscleMax = Math.max(1, ...muscleEntries.map(([, value]) => value));
  const muscleRows = muscleEntries.length ? muscleEntries.map(([name, value]) => `<div class="analysis-timing-row"><span>${esc(name)}</span><div class="analysis-track"><span class="macro-protein" style="width:${Math.round(value / muscleMax * 100)}%"></span></div><strong>${Math.round(value).toLocaleString()} kg·次</strong></div>`).join("") : `<div class="analysis-empty">這段期間尚無可計算的重量 × 次數紀錄。</div>`;
  const muscleMap = renderMuscleBodyMap(analytics);
  const workoutMax = Math.max(1, ...analytics.buckets.map((item) => item.minutes));
  const trendBars = analytics.buckets.map((item) => {
    const height = item.minutes ? Math.max(6, Math.round(item.minutes / workoutMax * 100)) : 3;
    return `<div class="analysis-chart-col"><strong>${item.minutes || ""}</strong><div class="analysis-chart-track"><span style="height:${height}%" title="${item.minutes} 分鐘"></span></div><small>${item.label}</small></div>`;
  }).join("");
  const weeklyRows = analytics.weeklyProgress.map((item) => `<div class="analysis-week-row"><span>${item.current ? "本週" : `${item.start.getMonth() + 1}/${item.start.getDate()}`}</span><div class="analysis-track"><span class="${item.complete ? "macro-protein" : ""}" style="width:${Math.min(100, Math.round(item.count / target * 100))}%"></span></div><strong>${item.count}/${target}</strong></div>`).join("");
  const nutrition = summarizeNutrition(state, nutritionSummaryPeriod, 0);
  const nutritionMacroKcal = { protein: nutrition.recordedTotals.proteinG * 4, carbs: nutrition.recordedTotals.carbsG * 4, fat: nutrition.recordedTotals.fatG * 9 };
  const nutritionMacroTotal = nutritionMacroKcal.protein + nutritionMacroKcal.carbs + nutritionMacroKcal.fat;
  const nutritionMacroRows = [["蛋白質", nutrition.recordedTotals.proteinG, "g", nutritionMacroKcal.protein, "macro-protein"], ["碳水", nutrition.recordedTotals.carbsG, "g", nutritionMacroKcal.carbs, "macro-carbs"], ["脂肪", nutrition.recordedTotals.fatG, "g", nutritionMacroKcal.fat, "macro-fat"]].map(([label, value, unit, kcal, tone]) => `<div class="analysis-macro-row"><div><strong>${label}</strong><span>${Math.round(value)} ${unit}</span></div><div class="analysis-track"><span class="${tone}" style="width:${nutritionMacroTotal ? Math.round(kcal / nutritionMacroTotal * 100) : 0}%"></span></div><small>${nutritionMacroTotal ? `${Math.round(kcal / nutritionMacroTotal * 100)}% 熱量占比` : "—"}</small></div>`).join("");
  const todayKey = localDateKey(new Date());
  const todayComplete = state.mealDayStatuses.some((item) => item.dateKey === todayKey && item.complete);
  const nutritionCompleteControl = nutritionSummaryPeriod === "day"
    ? `<div class="nutrition-complete-control"><span>${todayComplete ? "今天已標記為完整記錄日" : "當天餐點都記錄完後標記完整；未記錄日不視為零攝取。"}</span>${button(todayComplete ? "取消完整標記" : "標記今天完整", "toggle-meal-day", { className: "btn-small btn-soft", attrs: "data-date=" + todayKey + " data-complete=" + (todayComplete ? "false" : "true") })}</div>`
    : `<div class="nutrition-days">${Array.from({ length: 7 }, (_, index) => { const date = new Date(); date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + index); const dateKey = localDateKey(date); const complete = state.mealDayStatuses.some((item) => item.dateKey === dateKey && item.complete); const future = dateKey > todayKey; return `<div class="nutrition-day-row"><span>${["一", "二", "三", "四", "五", "六", "日"][index]} · ${dateKey.slice(5)}</span><span class="${complete ? "complete-label" : ""}">${complete ? "完整" : "未確認"}</span>${future ? "" : button(complete ? "取消" : "標記完整", "toggle-meal-day", { className: "btn-small btn-soft", attrs: "data-date=" + dateKey + " data-complete=" + (complete ? "false" : "true") })}</div>`; }).join("")}</div><p class="analysis-caption">每週至少確認 5 天，系統才會比較攝取量與每日能量估算；未確認的日期不會當成零攝取。</p>`;
  const energy = calculateEnergyProfile(state.profile);
  const nutritionComparison = nutrition.comparison === "insufficient" ? "資料不足，尚不能比較" : nutrition.comparison === "below_reference" ? "低於估算參考值" : nutrition.comparison === "above_reference" ? "高於估算參考值" : "接近估算參考值";
  const nutritionAIButton = nutritionAiBusy ? `<button class="btn btn-primary btn-small" type="button" disabled>正在產生摘要…</button>` : button("AI 摘要", "nutrition-ai-summary", { className: "btn-primary btn-small", icon: "spark" });
  const nutritionResult = nutritionAiResult?.period === nutritionSummaryPeriod ? `<div class="nutrition-ai-result"><strong>AI 摘要</strong><p>${esc(nutritionAiResult.summary)}</p><small>依據 ${nutritionAiResult.completeDays} 個完整記錄日</small></div>` : "";
  const nutritionPeriodButtons = [["day", "今天"], ["week", "本週"]].map(([key, label]) => `<button type="button" data-action="nutrition-period" data-period="${key}" class="period-tab ${nutritionSummaryPeriod === key ? "active" : ""}" aria-pressed="${nutritionSummaryPeriod === key}">${label}</button>`).join("");
  const correlation = analytics.dailyMealWorkoutCorrelation;
  const correlationText = correlation == null
    ? `目前有 ${analytics.pairedDays} 天同時記錄飲食與重訓；累積至少 5 天後，才會顯示兩者是否一起變化。`
    : `依 ${analytics.pairedDays} 天的紀錄，${Math.abs(correlation) < 0.25 ? "目前看不出明顯關聯。" : correlation > 0 ? "兩項數值大致一起升降。" : "兩項數值大致朝相反方向變化。"} 這只表示同時變化，不代表一者造成另一者。`;
  const cardioRows = analytics.cardioCount ? `<div class="cardio-summary"><div><strong>${analytics.cardioMinutes}</strong><span>有氧分鐘</span></div><div><strong>${analytics.cardioAvgHeartRateBpm ?? "—"}</strong><span>${analytics.cardioAvgHeartRateBpm ? "平均心率（次/分鐘）" : "心率未記錄"}</span></div><div><strong>${analytics.cardioCount}</strong><span>有氧次數</span></div></div><div class="analysis-empty">目前只記錄平均心率，尚無運動過程中的心率變化與消耗熱量資料，因此暫不顯示心率區間或消耗熱量。</div>` : `<div class="analysis-empty">本期間尚無有氧紀錄。開始記錄有氧時間與平均心率後，這裡會呈現訓練摘要；目前不會估算心率區間或消耗熱量。</div>`;
  const earnedBadges = analytics.badges.filter((badge) => badge.earned);
  const badgeCards = analytics.badges.map((badge) => `<div class="badge-chip ${badge.earned ? "earned" : ""}"><span>${badge.earned ? "✓" : "○"}</span><div><strong>${esc(badge.name)}</strong><small>${esc(badge.detail)}</small>${!badge.earned && badge.goal > 1 ? `<small>進度 ${badge.progress}/${badge.goal}</small>` : ""}</div></div>`).join("");
  const aiPanel = aiBusy ? `<div class="analysis-ai-body"><div class="loading-skeleton" style="height:90px;margin:12px 0"></div><p class="tiny">正在整理訓練量、肌群分布與可用心率摘要。餐點資料不會送入。</p></div>` : report ? `<div class="analysis-ai-body"><p>${esc(report.summary)}</p><div class="recommendation"><span class="recommendation-icon">${icon("spark")}</span><h3>給下週的一個建議</h3><p>${esc(report.recommendation)}</p></div><p class="tiny">生成於 ${formatDate(report.generatedAt, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · 僅使用訓練資料</p></div>` : `<div class="analysis-ai-body"><p>可根據本週頻率、訓練量變化、主要肌群與可用心率摘要，產出一項有依據的下週建議。</p>${button("產生本週 AI 建議", "generate-report", { className: "btn-primary btn-small", icon: "spark" })}</div>`;
  const periodButtons = [["week", "週"], ["month", "月"], ["year", "年"]].map(([key, label]) => `<button type="button" data-action="report-period" data-period="${key}" class="period-tab ${reportPeriod === key ? "active" : ""}" aria-pressed="${reportPeriod === key}">${label}</button>`).join("");
  return `<div class="page-head"><div><div class="eyebrow">INSIGHTS & CONSISTENCY</div><h1>數據分析與回顧</h1><p class="page-subtitle">從飲食、訓練量與習慣維持看見進步，資料不足時會明確說明。</p></div><div class="head-actions">${periodAction}</div></div>
    ${renderGardenWidget(state, analytics)}
    <section class="report-hero"><div class="eyebrow">PERSONAL PROGRESS</div><h2>${periodLabel}</h2><p>營養數值來自你確認的餐點紀錄；訓練量採組數 × 次數 × 重量，分類會依常見動作名稱推定。</p><div class="report-stats"><div class="report-stat"><span>運動次數</span><strong>${analytics.workouts.length}<small> 次</small></strong></div><div class="report-stat"><span>運動時間</span><strong>${analytics.workouts.reduce((sum, item) => sum + Number(item.durationMin || 0), 0)}<small> 分鐘</small></strong></div><div class="report-stat"><span>力量訓練量</span><strong>${Math.round(analytics.strengthVolume).toLocaleString()}<small> kg·次</small></strong></div><div class="report-stat"><span>餐點平均熱量</span><strong>${analytics.mealDays ? Math.round(analytics.nutrition.caloriesKcal / analytics.mealDays).toLocaleString() : "—"}<small>${analytics.mealDays ? " kcal / 記錄日" : " 尚無資料"}</small></strong></div></div></section>
    <section class="analysis-period-toolbar"><div class="period-tabs" role="group" aria-label="分析時間區間">${periodButtons}</div><div class="week-toolbar"><button class="icon-button" type="button" data-action="report-period-prev" aria-label="前一${reportPeriod === "week" ? "週" : reportPeriod === "month" ? "月" : "年"}">${icon("left")}</button><strong class="week-label">${periodLabel}</strong><button class="icon-button" type="button" data-action="report-period-next" aria-label="下一個期間" ${reportPeriodOffset >= 0 ? "disabled" : ""}>${icon("right")}</button>${reportPeriodOffset !== 0 ? button("回到目前", "report-period-today", { className: "btn-small" }) : ""}</div></section>
    <div class="grid grid-2 analysis-grid"><section class="card card-pad"><div class="section-title"><div><h2>運動時間趨勢</h2><p>${reportPeriod === "week" ? "每日" : reportPeriod === "month" ? "每週" : "每月"}運動分鐘數</p></div><span class="tag">${analytics.workouts.length} 次</span></div><div class="analysis-chart" style="--analysis-count:${analytics.buckets.length}">${trendBars}</div><p class="analysis-caption">看出訓練量在期間內何時集中；分鐘數不代表訓練品質。</p></section>
    <section class="card card-pad nutrition-insight"><div class="section-title"><div><h2>飲食 × 能量參考</h2><p>每日總熱量與三大營養素，不分析用餐時段。</p></div><div class="period-tabs">${nutritionPeriodButtons}</div></div><div class="analysis-nutrition-total"><strong>${Math.round(nutrition.recordedTotals.caloriesKcal).toLocaleString()}</strong><span>${nutritionSummaryPeriod === "day" ? "今日 kcal" : "本週 kcal"}</span><small>${nutrition.completeDayCount} 天完整記錄 · ${nutritionComparison}</small></div>${nutritionMacroRows}<div class="nutrition-reference"><div><span>基礎代謝估算</span><strong>${energy.bmrKcal ? energy.bmrKcal + " kcal / 日" : "請先完成個人資料"}</strong></div><div><span>每日能量需求估算</span><strong>${energy.tdeeKcal ? energy.tdeeKcal + " kcal / 日" : "請先完成個人資料"}</strong></div><a href="#settings" data-route="settings">設定身高、體重、年齡與活動量 →</a></div>${nutritionCompleteControl}<div class="nutrition-summary-action">${nutritionAIButton}<span>按下摘要時，只會送出營養合計、完整記錄天數、基礎代謝與每日能量估算，以及同日運動摘要；不會傳送姓名、照片或餐點明細。</span></div>${nutritionResult}<p class="analysis-caption">依據身高、體重、年齡、生理性別與日常活動程度估算，僅供一般參考，不構成醫療建議。</p></section>
    <section class="card card-pad muscle-balance-card"><div class="section-title"><div><div class="eyebrow">BODY CHECK</div><h2>重訓訓練量與肌群平衡</h2><p>把本期重量 × 次數訓練量標在人體圖上，快速看出訓練集中在哪裡。</p></div><span class="tag">${analytics.setCount} 組 · ${analytics.repCount} 次</span></div><div class="analysis-volume-total"><strong>${Math.round(analytics.strengthVolume).toLocaleString()}</strong><span>kg·次 總訓練量</span></div>${muscleMap}<details class="muscle-details"><summary>查看各肌群訓練量明細</summary>${muscleRows}<p class="analysis-caption">自填或未辨識的動作會列在「其他 / 未分類」。自重動作目前不計入 kg·次。</p></details></section>
    <section class="card card-pad"><div class="section-title"><div><h2>有氧與心率</h2><p>以已記錄欄位摘要，不補造感測數據</p></div><span class="tag orange">${analytics.heartRateCoverage ? `心率覆蓋 ${Math.round(analytics.heartRateCoverage * 100)}%` : "資料有限"}</span></div>${cardioRows}</section>
    <section class="card card-pad"><div class="section-title"><div><h2>飲食 × 訓練量</h2><p>同一天有餐點與重訓紀錄的探索性關聯</p></div><span class="tag blue">${correlation == null ? "樣本不足" : `r ${correlation.toFixed(2)}`}</span></div><div class="analysis-correlation"><strong>${correlation == null ? "—" : correlation > 0.25 ? "同向變動" : correlation < -0.25 ? "反向變動" : "關聯不明顯"}</strong><p>${correlationText}</p></div><p class="analysis-caption">沒有依「吃得多」或「消耗熱量」加分；飲食與運動資料只作個人回顧，不代表因果。</p></section>
    <section class="card card-pad"><div class="section-title"><div><h2>每週目標維持率</h2><p>最近 8 週實際完成次數 / 個人週目標 ${target} 次</p></div><span class="tag">${analytics.goalRate == null ? "—" : `${analytics.goalRate}%`}</span></div><div class="analysis-weekly-bars">${weeklyRows}</div><p class="analysis-caption">維持率 = 達標的完整週數 ÷ 已經過的完整週數；本週另列進度，不納入分母。</p></section></div>
    <section class="card card-pad analysis-game"><div class="section-title"><div><h2>運動里程碑徽章</h2><p>依實際累積運動時間與紀錄解鎖，沒有點數兌換。</p></div><span class="tag">已解鎖 ${earnedBadges.length} / ${analytics.badges.length}</span></div><div class="badge-grid">${badgeCards}</div></section>
    <section class="card card-pad analysis-ai"><div class="section-title"><div><h2>本週個人化 AI 建議</h2><p>參考運動頻率、重量 × 次數趨勢、肌群分布與已記錄心率</p></div><span class="tag blue">只使用運動資料</span></div><div class="analysis-ai-toolbar"><div class="week-toolbar"><button class="icon-button" type="button" data-action="report-week-prev" aria-label="前一週">${icon("left")}</button><strong class="week-label">${reportWeekOffset === 0 ? "本週" : formatWeekRange(week)}</strong><button class="icon-button" type="button" data-action="report-week-next" aria-label="下一週" ${reportWeekOffset >= 0 ? "disabled" : ""}>${icon("right")}</button>${reportWeekOffset !== 0 ? button("回到本週", "report-week-today", { className: "btn-small" }) : ""}</div><span class="tag gray">${report ? "已保存建議" : "尚未產生"}</span></div>${aiPanel}</section>
    <div class="disclaimer" style="margin-top:17px">${icon("info")}<span>只有在你同意並按下「AI 摘要」時，彙總營養數值、基礎代謝與每日能量估算，以及同日訓練摘要才會送出供 AI 整理；不會傳送姓名、照片或餐點明細。心率區間與運動消耗熱量目前沒有足夠資料顯示。圖表中的關聯只表示數值同時變化，不代表因果；估算結果不能取代醫療建議。</span></div>`;
}

function renderSettings(state) {
  const profile = state.profile;
  const consent = Boolean(profile.aiConsentAt);
  const nutritionConsent = Boolean(profile.aiNutritionConsentAt);
  const goalOptions = Object.entries(GOALS).map(([key, item]) => `<option value="${key}" ${profile.primaryGoal === key ? "selected" : ""}>${esc(item.label)}</option>`).join("");
  return `<div class="page-head"><div><div class="eyebrow">YOUR ACCOUNT</div><h1>帳號與設定</h1><p class="page-subtitle">管理個人目標、AI 使用同意與帳戶資料。</p></div></div><div class="settings-grid"><nav class="card settings-nav" aria-label="設定分類"><button class="active" type="button" data-action="settings-scroll" data-target="profile-settings">${icon("settings")}個人資料</button><button type="button" data-action="settings-scroll" data-target="privacy-settings">${icon("shield")}AI 與隱私</button><button type="button" data-action="settings-scroll" data-target="data-settings">${icon("download")}資料管理</button></nav><div class="home-main"><section class="card card-pad settings-section" id="profile-settings"><div class="section-title"><div><h2>個人資料與目標</h2><p>個人資料與目標會保存在你的帳戶。</p></div><span class="avatar">${esc(initials(profile.displayName))}</span></div><form id="profile-form"><div class="form-grid"><div class="field"><label for="profile-name">顯示名稱</label><input class="input" id="profile-name" name="displayName" maxlength="40" required value="${esc(profile.displayName)}"></div><div class="field"><label for="profile-email">Google 帳號</label><input class="input" id="profile-email" value="${esc(profile.email)}" readonly aria-readonly="true"><span class="field-hint">此欄位同步自目前登入的 Google 帳戶。</span></div><div class="field"><label for="profile-goal">主要目標</label><select class="select" id="profile-goal" name="primaryGoal">${goalOptions}</select></div><div class="field"><label for="profile-target">每週運動目標</label><select class="select" id="profile-target" name="weeklyTargetSessions">${[1,2,3,4,5,6,7].map((n) => `<option value="${n}" ${Number(profile.weeklyTargetSessions) === n ? "selected" : ""}>每週 ${n} 次</option>`).join("")}</select></div><div class="field"><label>時區</label><input class="input" value="台灣時間" readonly></div></div><div class="energy-profile-fields"><div class="energy-profile-heading"><strong>能量需求估算資料</strong><span>選填，完成後可在回顧頁比較完整記錄日與每日能量需求估算結果。</span></div><div class="form-grid"><div class="field"><label for="profile-age">年齡</label><input class="input" id="profile-age" name="ageYears" type="number" min="13" max="110" step="1" value="${esc(profile.ageYears ?? "")}"></div><div class="field"><label for="profile-height">身高（公分）</label><input class="input" id="profile-height" name="heightCm" type="number" min="100" max="250" step="0.1" value="${esc(profile.heightCm ?? "")}"></div><div class="field"><label for="profile-weight">目前體重（公斤）</label><input class="input" id="profile-weight" name="currentWeightKg" type="number" min="25" max="350" step="0.1" value="${esc(profile.currentWeightKg ?? "")}"></div><div class="field"><label for="profile-formula">代謝估算用的生理性別</label><select class="select" id="profile-formula" name="energyFormulaCoefficient"><option value="">請選擇</option><option value="female" ${profile.energyFormulaCoefficient === "female" ? "selected" : ""}>女性</option><option value="male" ${profile.energyFormulaCoefficient === "male" ? "selected" : ""}>男性</option></select></div><div class="field"><label for="profile-activity">日常活動程度</label><select class="select" id="profile-activity" name="activityLevel"><option value="">請選擇</option><option value="sedentary" ${profile.activityLevel === "sedentary" ? "selected" : ""}>久坐少動</option><option value="light" ${profile.activityLevel === "light" ? "selected" : ""}>輕度活動</option><option value="moderate" ${profile.activityLevel === "moderate" ? "selected" : ""}>中度活動</option><option value="high" ${profile.activityLevel === "high" ? "selected" : ""}>高度活動</option><option value="veryHigh" ${profile.activityLevel === "veryHigh" ? "selected" : ""}>非常高活動</option></select></div></div><p class="field-hint">依年齡、身高、體重、生理性別與日常活動程度估算；資料可隨時修改或清空。</p></div><div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn btn-primary" type="submit">儲存設定</button></div></form></section>
    <section class="card card-pad settings-section" id="privacy-settings"><div class="section-title"><div><h2>AI 與隱私</h2><p>使用 AI 前會說明資料傳送範圍，並由你決定是否同意。</p></div><span class="tag ${consent ? "" : "gray"}">${consent ? "已同意" : "尚未同意"}</span></div><div class="setting-row"><div class="setting-copy"><strong>AI 使用同意</strong><span>${consent ? `同意時間：${formatLongDate(profile.aiConsentAt)}` : "未同意時仍可手動記錄運動與餐點。"}</span></div><div class="setting-actions">${consent ? button("撤回同意", "revoke-consent", { className: "btn-small" }) : button("查看說明", "show-consent", { className: "btn-small btn-soft" })}</div></div><div class="setting-row"><div class="setting-copy"><strong>飲食 AI 摘要</strong><span>${nutritionConsent ? "已同意，僅在點選摘要時傳送彙總資料。" : "尚未同意；飲食圖表仍可正常使用。"}</span></div><div class="setting-actions">${nutritionConsent ? button("撤回飲食同意", "revoke-nutrition-consent", { className: "btn-small" }) : button("查看資料範圍", "show-nutrition-consent", { className: "btn-small btn-soft" })}</div></div><div class="no-data-notice">${icon("info")}<span>餐點照片只會在你啟動辨識時傳送至 AI，不會保存原圖；每週 AI 建議會傳送運動次數、時間、組數與重量 × 次數趨勢摘要，不包含餐點資料。AI 估算僅供參考，不構成醫療建議。</span></div></section>
    <section class="card card-pad settings-section" id="data-settings"><div class="section-title"><div><h2>資料管理</h2><p>匯出、清除或結束目前帳戶。</p></div></div><div class="setting-row"><div class="setting-copy"><strong>匯出個人資料</strong><span>將你的運動、餐點、目標與回顧整理成備份檔。</span></div><div class="setting-actions">${button("匯出資料", "export-data", { className: "btn-small", icon: "download" })}</div></div><div class="setting-row"><div class="setting-copy"><strong>登出</strong><span>登出 Google 帳戶；雲端資料會保留於你的帳戶中。</span></div><div class="setting-actions">${button("登出", "logout", { className: "btn-small" })}</div></div><div class="setting-row"><div class="setting-copy"><strong>刪除帳戶資料</strong><span>永久刪除此帳戶的個人設定、計畫、紀錄與回顧。</span></div><div class="setting-actions">${button("刪除資料", "delete-account", { className: "btn-small btn-danger", icon: "trash" })}</div></div></section><div class="tiny text-right">只有你登入後，才能查看自己的資料。</div></div></div>`;
}

function emptyState(title, message, symbol, action, actionLabel) {
  return `<div class="empty-state"><div><span class="empty-state-icon">${icon(symbol)}</span><h3>${esc(title)}</h3><p>${esc(message)}</p>${action ? button(actionLabel, action, { className: "btn-small btn-soft", icon: "plus" }) : ""}</div></div>`;
}

function currentTimeParts(value = new Date()) {
  return { date: localDate(value), time: `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}` };
}

function renderModal(state) {
  if (!modalState) return "";
  if (modalState.type === "plan") return renderPlanModal(modalState.payload, state);
  if (modalState.type === "workout") return renderWorkoutModal(modalState.payload, state);
  if (modalState.type === "meal-upload") return renderMealUploadModal(modalState.payload);
  if (modalState.type === "meal-edit") return renderMealEditModal(modalState.payload);
  if (modalState.type === "consent") return renderConsentModal(modalState.payload);
  if (modalState.type === "confirm") return renderConfirmModal(modalState.payload);
  return "";
}

function renderPlanModal(input = {}, state) {
  const plan = input.id ? state.plans.find((item) => item.id === input.id) : null;
  const scheduled = plan ? currentTimeParts(new Date(plan.scheduledAt)) : currentTimeParts(new Date(Date.now() + 3600_000));
  const dateValue = plan ? scheduled.date : input.date || scheduled.date;
  const timeValue = plan ? scheduled.time : input.time || scheduled.time;
  const isEdit = Boolean(plan);
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">${isEdit ? "編輯運動計畫" : "新增運動計畫"}</h2><p>安排適合自己的時間與活動。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><form id="plan-form"><div class="modal-body"><input type="hidden" name="id" value="${plan?.id ?? ""}"><div class="form-grid"><div class="field full"><label for="plan-title">計畫名稱</label><input class="input" id="plan-title" name="title" maxlength="60" required placeholder="例如：下肢力量訓練" value="${esc(plan?.title ?? "")}"></div><div class="field"><label for="plan-type">活動類型</label><select class="select" id="plan-type" name="activityType"><option value="strength" ${plan?.activityType !== "cardio" ? "selected" : ""}>重訓</option><option value="cardio" ${plan?.activityType === "cardio" ? "selected" : ""}>有氧</option></select></div><div class="field"><label for="plan-duration">預計時間（分鐘）</label><input class="input" id="plan-duration" name="plannedDurationMin" type="number" min="5" max="300" step="5" value="${plan?.plannedDurationMin ?? 45}"></div><div class="field"><label for="plan-date">日期</label><input class="input" id="plan-date" name="date" type="date" required value="${dateValue}"></div><div class="field"><label for="plan-time">時間</label><input class="input" id="plan-time" name="time" type="time" required value="${timeValue}"></div><div class="field full"><label>站內提醒</label><div class="setting-row" style="padding:8px 0 0;border-top:0"><div class="setting-copy"><strong>時間到時顯示站內提醒</strong><span>網站關閉時不會通知。</span></div><button class="toggle" id="plan-reminder" type="button" role="switch" aria-label="站內提醒" aria-checked="${plan?.reminderEnabled ?? true}"></button></div></div></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">${isEdit ? "儲存變更" : "建立計畫"}</button></footer></form></section></div>`;
}

function renderExerciseSet(set, index) {
  return `<div class="set-row" data-set-row><span class="set-label" data-set-number>第 ${index + 1} 組</span><label>次數<input class="input" name="exerciseReps" type="number" min="1" max="200" step="1" aria-label="第 ${index + 1} 組次數" value="${esc(set.reps ?? "")}" placeholder="10"></label><label>重量 kg<input class="input" name="exerciseWeight" type="number" min="0" max="500" step="0.5" aria-label="第 ${index + 1} 組重量公斤" value="${esc(set.weightKg ?? "")}" placeholder="0"></label><button class="icon-button set-remove" type="button" data-action="remove-set" aria-label="移除第 ${index + 1} 組">${icon("close")}</button></div>`;
}

function renderTrainingTitleChooser(currentTitle = "") {
  const isPreset = TRAINING_TITLE_CHOICES.includes(currentTitle);
  const selected = isPreset ? currentTitle : currentTitle ? CUSTOM_CHOICE : "";
  return `<div data-choice-control><select class="select" id="workout-title-choice" name="titleChoice" data-choice-selector required><option value="">請選擇訓練分類</option>${TRAINING_TITLE_CHOICES.map((title) => `<option value="${esc(title)}" ${selected === title ? "selected" : ""}>${esc(title)}</option>`).join("")}<option value="${CUSTOM_CHOICE}" ${selected === CUSTOM_CHOICE ? "selected" : ""}>其他（自行填寫）</option></select><div class="choice-custom ${selected === CUSTOM_CHOICE ? "" : "hidden"}" data-choice-custom><input class="input" name="titleOther" maxlength="60" aria-label="自填訓練名稱" placeholder="例如：胸肩三頭、慢跑" value="${selected === CUSTOM_CHOICE ? esc(currentTitle) : ""}"></div></div>`;
}

function renderExerciseEditor(exercise) {
  const sets = exercise.sets?.length ? exercise.sets : [{ setNo: 1, reps: "", weightKg: "" }];
  const setRows = sets.slice(0, 20).map(renderExerciseSet).join("");
  const name = String(exercise.name || "");
  const isPreset = EXERCISE_CHOICES.has(name);
  const selected = isPreset ? name : name ? CUSTOM_CHOICE : "";
  const options = Object.entries(EXERCISE_GROUPS).map(([group, names]) => `<optgroup label="${esc(group)}">${names.map((item) => `<option value="${esc(item)}" ${selected === item ? "selected" : ""}>${esc(item)}</option>`).join("")}</optgroup>`).join("");
  return `<section class="exercise-row" data-exercise-row><div class="exercise-main"><div class="exercise-name-fields" data-choice-control><select class="select" name="exerciseNameChoice" aria-label="訓練動作" data-choice-selector><option value="">選擇常見訓練動作</option>${options}<option value="${CUSTOM_CHOICE}" ${selected === CUSTOM_CHOICE ? "selected" : ""}>其他（自行填寫）</option></select><div class="choice-custom ${selected === CUSTOM_CHOICE ? "" : "hidden"}" data-choice-custom><input class="input" name="exerciseNameOther" maxlength="80" aria-label="自填訓練動作" placeholder="輸入訓練動作" value="${selected === CUSTOM_CHOICE ? esc(name) : ""}"></div></div><button class="icon-button" type="button" data-action="remove-exercise" aria-label="移除動作">${icon("trash")}</button></div><div class="exercise-set-list">${setRows}</div><button class="btn btn-small exercise-add-set" type="button" data-action="add-set">${icon("plus")}新增一組</button></section>`;
}

function renderWorkoutModal(input = {}, state) {
  const workout = input.id ? state.workouts.find((item) => item.id === input.id) : null;
  const plan = input.planId ? state.plans.find((item) => item.id === input.planId) : null;
  const base = workout || {};
  const type = base.activityType || plan?.activityType || input.activityType || "strength";
  const parts = workout ? currentTimeParts(new Date(workout.performedAt)) : currentTimeParts(new Date());
  const initialExercises = base.exercises?.length ? base.exercises : [{ name: "", sets: [{ setNo: 1, reps: "", weightKg: "" }] }];
  const exerciseRows = initialExercises.map((exercise) => renderExerciseEditor(exercise)).join("");
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal wide" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">${workout ? "編輯訓練紀錄" : "新增運動紀錄"}</h2><p>重量、時間、次數不得為負值；心率為選填。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><form id="workout-form"><div class="modal-body"><input type="hidden" name="id" value="${workout?.id ?? ""}"><input type="hidden" name="planId" value="${workout?.planId ?? plan?.id ?? ""}"><div class="form-grid"><div class="field"><label for="workout-type">活動類型</label><select class="select" id="workout-type" name="activityType"><option value="strength" ${type === "strength" ? "selected" : ""}>重訓</option><option value="cardio" ${type === "cardio" ? "selected" : ""}>有氧</option></select></div><div class="field"><label for="workout-title-choice">訓練名稱</label>${renderTrainingTitleChooser(base.title || plan?.title || "")}</div><div class="field"><label for="workout-date">日期</label><input class="input" id="workout-date" name="date" type="date" required value="${parts.date}"></div><div class="field"><label for="workout-time">開始時間</label><input class="input" id="workout-time" name="time" type="time" required value="${parts.time}"></div><div class="field"><label for="workout-duration">運動時間（分鐘）</label><input class="input" id="workout-duration" name="durationMin" type="number" min="1" max="1440" required value="${base.durationMin ?? plan?.plannedDurationMin ?? ""}"></div><div class="field cardio-field ${type !== "cardio" ? "hidden" : ""}"><label for="workout-distance">距離（km，選填）</label><input class="input" id="workout-distance" name="distanceKm" type="number" min="0" step="0.1" value="${base.distanceKm ?? ""}"></div><div class="field"><label for="workout-heart">平均心率（次/分鐘，選填）</label><input class="input" id="workout-heart" name="avgHeartRateBpm" type="number" min="30" max="240" value="${base.avgHeartRateBpm ?? ""}"></div><div class="field full strength-field ${type !== "strength" ? "hidden" : ""}"><label>訓練動作</label><div class="exercise-head"><span>動作名稱</span><span>每組個別輸入次數與重量</span><span></span></div><div class="exercise-list" id="exercise-list">${exerciseRows}</div><button class="btn btn-small" style="margin-top:9px" data-action="add-exercise" type="button">${icon("plus")}新增動作</button></div><div class="field full"><label for="workout-notes">備註（選填）</label><textarea class="textarea" id="workout-notes" name="notes" maxlength="500" placeholder="記下今天的狀態、感受或調整">${esc(base.notes || "")}</textarea></div></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">儲存訓練</button></footer></form></section></div>`;
}

function renderMealUploadModal(payload = {}) {
  const preview = pendingMealUrl ? `<div class="meal-preview"><div class="preview-image-wrap"><img class="preview-image" src="${pendingMealUrl}" alt="待辨識餐點照片"><button class="preview-remove" type="button" data-action="remove-pending-photo" aria-label="移除照片">${icon("close")}</button></div><div><span class="tag orange">暫存照片</span><h3 style="margin:11px 0 5px;font-size:14px">${esc(pendingMealFile?.name ?? "餐點照片")}</h3><p class="tiny">照片只暫存在此頁面，分析時會傳送至 AI；不會保存原圖。</p>${payload.error ? `<div class="form-error show" style="margin:9px 0">${esc(payload.error)}</div>` : ""}${aiBusy ? `<div class="loading-skeleton" style="min-height:38px;margin-top:13px"></div><p class="tiny">正在分析餐點照片…</p>` : `<button class="btn btn-primary btn-small" type="button" data-action="analyze-meal">${icon("spark")}分析餐點照片</button>`}</div></div>` : `<div class="upload-zone"><div><span class="upload-zone-icon">${icon("upload")}</span><h3>選擇餐點照片</h3><p>JPG、PNG、WebP，檔案上限 8 MB；分析時會傳送照片，原圖不會留存。</p><input class="hidden" id="modal-meal-file" type="file" accept="image/png,image/jpeg,image/webp"><button class="btn btn-primary btn-small" type="button" data-action="choose-modal-photo">${icon("upload")}選擇照片</button></div></div>`;
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">照片餐點估算</h2><p>先確認估算結果，再決定是否保存。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><div class="modal-body">${preview}<div class="disclaimer" style="margin-top:15px">${icon("info")}<span>AI 估算可能有誤差。使用前需同意將餐點照片送至 AI 辨識處理。</span></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="manual-from-photo">手動輸入</button><button class="btn" type="button" data-action="close-modal">取消</button></footer></section></div>`;
}

function renderMealEditModal(input = {}) {
  const item = input.item || {};
  const parts = currentTimeParts(input.mealAt ? new Date(input.mealAt) : new Date());
  const imageMarkup = pendingMealUrl ? `<img class="meal-edit-preview" src="${pendingMealUrl}" alt="暫存中的餐點照片">` : `<div class="meal-edit-preview" style="display:grid;place-items:center;color:var(--green-700)">${icon("meal")}</div>`;
  const fields = [["name", "食物名稱", item.name || "餐點", "text"], ["portionText", "份量描述", item.portionText || "約 1 份", "text"], ["caloriesKcal", "熱量 kcal", item.caloriesKcal ?? 620, "number"], ["proteinG", "蛋白質 g", item.proteinG ?? 34, "number"], ["carbsG", "碳水 g", item.carbsG ?? 68, "number"], ["fatG", "脂肪 g", item.fatG ?? 22, "number"]];
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal wide" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">確認餐點資料</h2><p>請核對食物與份量，營養素可以修改。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><form id="meal-form"><div class="modal-body"><div class="meal-edit-layout">${imageMarkup}<div class="meal-edit-fields">${fields.map(([name, label, value, type]) => `<div class="field"><label for="meal-${name}">${label}</label><input class="input" id="meal-${name}" name="${name}" type="${type}" ${type === "number" ? "min=0 step=1 required" : "required maxlength=80"} value="${esc(value)}"></div>`).join("")}<div class="field"><label for="meal-date">用餐日期</label><input class="input" id="meal-date" name="date" type="date" required value="${parts.date}"></div><div class="field"><label for="meal-time">用餐時間</label><input class="input" id="meal-time" name="time" type="time" required value="${parts.time}"></div></div></div><div class="disclaimer" style="margin-top:14px">${icon("info")}<span>${input.estimated ? "數值為AI 估算，保存前請確認。" : "儲存後僅保留你確認的營養資料，不保存原始照片。"}</span></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">確認並儲存</button></footer></form></section></div>`;
}

function renderConsentModal(payload = {}) {
  const nutritionOnly = payload.next === "nutrition";
  const consentCopy = nutritionOnly
    ? "按下同意後，只有在你點選「AI 摘要」時，當日或當週的營養合計、完整記錄天數、基礎代謝與每日能量估算值，以及同日運動時間與訓練量才會送出供 AI 整理。"
    : "按下同意後，只有在你啟動相關功能時，完成分析所需的餐點照片或運動摘要才會送出供 AI 處理。";
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">AI 資料使用說明</h2><p>同意可分別管理，也可以隨時撤回。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><div class="modal-body"><p style="color:var(--ink-2);font-size:12px">${consentCopy} 不會傳送姓名、Google 電子郵件或餐點明細，也不會保存餐點原圖。</p><div class="no-data-notice" style="margin-top:14px">${icon("info")}<span>代謝與營養數值皆為估算參考，AI 摘要可能有誤差，不是醫療判斷。你也可以關閉視窗，繼續使用手動記錄與圖表。</span></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">稍後再說</button><button class="btn btn-primary" type="button" data-action="accept-consent" data-next="${esc(payload.next || "")}">我已了解並同意</button></footer></section></div>`;
}

function renderConfirmModal(payload = {}) {
  const seedDemo = payload.kind === "seed-demo-workouts";
  const deleteStart = payload.kind === "delete-account";
  const deleteFinal = payload.kind === "delete-account-final";
  const destructive = deleteStart || deleteFinal;
  const action = deleteStart ? "reauth-delete-account" : "confirm-delete";
  const actionLabel = seedDemo ? "加入示範紀錄" : deleteStart ? "以 Google 確認身分" : deleteFinal ? "永久刪除" : "刪除";
  const title = payload.title || (seedDemo ? "加入回顧示範紀錄？" : deleteFinal ? "最後確認：永久刪除所有資料？" : destructive ? "刪除所有資料？" : "確認刪除？");
  const message = payload.message || (seedDemo ? "會在你的帳戶加入 5 筆上週的示範訓練紀錄，讓你查看趨勢圖。之後可在「訓練紀錄」中搜尋並刪除示範紀錄。" : deleteFinal ? "你的登入身分已確認。這會永久刪除帳戶與個人設定、運動、餐點及回顧資料，且無法復原。" : destructive ? "為保護你的資料，請先以 Google 確認登入身分；完成後還需再次確認刪除。" : "刪除後無法復原這筆資料。");
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="alertdialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">${esc(title)}</h2><p>${esc(message)}</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn ${seedDemo ? "btn-primary" : "btn-danger"}" type="button" data-action="${action}">${deleteFinal ? icon("trash") : ""}${actionLabel}</button></footer></section></div>`;
}

function closeModal() {
  modalState = null;
  aiBusy = false;
  clearPendingPhoto();
  render();
}

function clearPendingPhoto() {
  if (pendingMealUrl) URL.revokeObjectURL(pendingMealUrl);
  pendingMealUrl = null;
  pendingMealFile = null;
}

function openMealUpload() {
  modalState = { type: "meal-upload", payload: {} };
  render();
}

async function analyzePendingMeal() {
  if (!pendingMealFile) {
    showToast("請先選擇照片", "選擇一張餐點圖片後再開始辨識。", "error");
    return;
  }
  const state = repository.getState();
  if (!state.profile.aiConsentAt) {
    modalState = { type: "consent", payload: { next: "meal" } };
    render();
    return;
  }
  aiBusy = true;
  modalState = { type: "meal-upload", payload: {} };
  render();
  try {
    const result = await firebaseAI.analyzeMealPhoto(pendingMealFile);
    aiBusy = false;
    modalState = { type: "meal-edit", payload: { item: result, estimated: true, mealAt: new Date().toISOString() } };
    render();
  } catch (error) {
    aiBusy = false;
    modalState = { type: "meal-upload", payload: { error: friendlyError(error, "照片辨識暫時無法完成，請稍後再試或改用手動輸入。") } };
    render();
  }
}

async function generateNutritionSummary() {
  if (nutritionAiBusy) return;
  const state = repository.getState();
  if (!state.profile.aiNutritionConsentAt) {
    modalState = { type: "consent", payload: { next: "nutrition" } };
    render();
    return;
  }
  const period = nutritionSummaryPeriod;
  const summary = summarizeNutrition(state, period);
  nutritionAiBusy = true;
  nutritionAiResult = null;
  render();
  try {
    const result = await firebaseAI.generateNutritionSummary(buildNutritionAISummary(summary, period));
    nutritionAiResult = { ...result, period, completeDays: summary.completeDayCount };
  } catch (error) {
    showToast("AI 摘要未能產生", friendlyError(error, "AI 摘要暫時無法產生，請稍後再試。"), "error");
  } finally {
    nutritionAiBusy = false;
    render();
  }
}

function downloadGardenSnapshot() {
  const state = repository.getState();
  const minutes = state.workouts.reduce((sum, item) => sum + Math.max(0, Number(item.durationMin) || 0), 0);
  const progress = getHabitTreeProgress(minutes);
  const canvas = document.createElement("canvas");
  canvas.width = 1200; canvas.height = 720;
  const context = canvas.getContext("2d");
  const sky = context.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, "#dfead8"); sky.addColorStop(1, "#f3e5c9");
  context.fillStyle = sky; context.fillRect(0, 0, 1200, 720);
  context.fillStyle = "#e8bc70"; context.beginPath(); context.arc(1000, 110, 42, 0, Math.PI * 2); context.fill();
  context.fillStyle = "#c8d2ac"; context.beginPath(); context.ellipse(260, 565, 430, 150, 0, 0, Math.PI * 2); context.fill();
  context.fillStyle = "#aebd8e"; context.beginPath(); context.ellipse(960, 575, 480, 170, 0, 0, Math.PI * 2); context.fill();
  context.fillStyle = "#aa966e"; context.fillRect(0, 615, 1200, 105);
  const treeX = 600, treeY = 470;
  context.fillStyle = "#815f40"; context.fillRect(treeX - 22, treeY - 160, 44, 170);
  const leafCount = 8 + progress.stageIndex * 7;
  for (let index = 0; index < leafCount; index += 1) {
    const angle = index * 2.4, radius = 35 + (index % 5) * 20;
    context.fillStyle = ["#668359", "#708d5b", "#57764e"][index % 3];
    context.beginPath(); context.ellipse(treeX + Math.cos(angle) * radius, treeY - 245 + Math.sin(angle) * radius * .7, 40, 33, angle, 0, Math.PI * 2); context.fill();
  }
  (state.gardenScene?.items || []).forEach((item) => {
    const decoration = GARDEN_DECORATIONS.find((entry) => entry.id === item.decorationId);
    if (!decoration) return;
    context.font = "40px sans-serif"; context.textAlign = "center";
    context.fillText(decoration.symbol, item.x * 1200, item.y * 720);
  });
  context.fillStyle = "#344b3b"; context.textAlign = "left"; context.font = "bold 33px 'Noto Serif TC', serif";
  context.fillText("我的習慣花園", 55, 70);
  context.font = "20px sans-serif"; context.fillText(`${progress.stage.name} · 累積運動 ${minutes.toLocaleString()} 分鐘`, 57, 108);
  const link = document.createElement("a");
  link.download = "motionwell-habit-garden.png"; link.href = canvas.toDataURL("image/png"); link.click();
}

async function generateReport() {
  if (aiBusy) return;
  const state = repository.getState();
  if (!state.profile.aiConsentAt) {
    modalState = { type: "consent", payload: { next: "report" } };
    render();
    return;
  }
  const week = getWeekView(reportWeekOffset);
  if (state.weeklyReports[week.key]) {
    showToast("本週回顧已保存", "每週只建立一份回顧，已為你顯示先前保存的內容。", "info");
    render();
    return;
  }
  const summary = summarizeWeek(state, week);
  aiBusy = true;
  render();
  try {
    const cached = await repository.getWeeklyReport(week.key);
    if (cached) {
      showToast("本週回顧已保存", "已載入先前建立的回顧，不會重新產生。", "info");
      return;
    }
    const review = await firebaseAI.generateWeeklyReview(buildWeeklyAIContext(state, week, summary), GOALS[state.profile.primaryGoal]?.label);
    const result = await repository.saveWeeklyReport(week.key, { ...review, weekStart: week.start.toISOString(), weekEnd: week.end.toISOString(), activityCount: summary.activityCount, totalMinutes: summary.totalMinutes, avgHeartRateBpm: summary.avgHeartRateBpm });
    showToast(result.created ? "本週回顧已產生" : "本週回顧已保存", result.created ? "AI 建議已保存，計畫不會自動變更。" : "其他分頁已建立本週回顧，已載入保存版本。", result.created ? "success" : "info");
  } catch (error) {
    showToast("回顧建議未能產生", friendlyError(error, "回顧建議暫時無法產生，請稍後再試；你的紀錄仍會保留。"), "error");
  } finally {
    aiBusy = false;
    render();
  }
}

function setPage(page) {
  currentPage = page;
  if (window.location.hash !== `#${page}`) window.location.hash = page;
  modalState = null;
  clearPendingPhoto();
  render();
  if (page === "home" || page === "plans") checkReminders();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function render() {
  const state = repository.getState();
  if (!authReady) root.innerHTML = `<main class="login-page"><section class="login-panel"><div class="login-card"><div class="eyebrow">MOTIONWELL</div><h2>正在連線</h2><p>正在確認登入狀態與個人資料…</p><div class="loading-skeleton" style="height:42px;margin-top:20px"></div></div></section></main>`;
  else if (authLoadError) root.innerHTML = `<main class="login-page"><section class="login-panel"><div class="login-card"><div class="eyebrow">MOTIONWELL</div><h2>資料暫時無法載入</h2><p>目前無法讀取你的個人資料，請重新載入頁面或稍後再試。</p><button class="btn btn-primary" type="button" data-action="reload-app">重新載入</button><div class="login-footer">你的資料沒有因此被變更。</div></div></section></main>`;
  else if (!repository.isAuthenticated()) root.innerHTML = renderLogin();
  else if (!state.profile.setupComplete) root.innerHTML = renderOnboarding(state);
  else root.innerHTML = renderShell(state);
}

function checkReminders() {
  const state = repository.getState();
  const now = new Date();
  const reminder = state.plans.find((plan) => {
    if (!plan.reminderEnabled || plan.status !== "planned" || state.reminderDismissed.includes(plan.id)) return false;
    const when = new Date(plan.scheduledAt);
    return localDateKey(when) === localDateKey(now) && (now - when) >= 0 && (now - when) <= 15 * 60_000;
  });
  if (reminder) {
    repository.markReminderDismissed(reminder.id);
    showToast("運動計畫提醒", `${reminder.title} · ${reminder.plannedDurationMin || "—"} 分鐘`, "info", 7000);
  }
}

function collectForm(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function mergeDateAndTime(date, time) {
  return new Date(`${date}T${time || "00:00"}:00`).toISOString();
}

function formError(form, message) {
  let error = form.querySelector(".form-error.dynamic");
  if (!error) {
    error = document.createElement("div");
    error.className = "form-error dynamic";
    (form.querySelector(".modal-body") || form).prepend(error);
  }
  error.textContent = message;
  error.classList.add("show");
}

function setExerciseTypeVisibility(type) {
  const strengthVisible = type === "strength";
  document.querySelectorAll(".strength-field").forEach((element) => {
    element.classList.toggle("hidden", !strengthVisible);
    element.querySelectorAll("[data-choice-selector]").forEach((select) => {
      const input = select.closest("[data-choice-control]")?.querySelector("[data-choice-custom] input");
      if (input) input.required = strengthVisible && select.value === CUSTOM_CHOICE;
    });
  });
  document.querySelectorAll(".cardio-field").forEach((element) => element.classList.toggle("hidden", type !== "cardio"));
}

function syncCustomChoice(select) {
  const control = select.closest("[data-choice-control]");
  const wrapper = control?.querySelector("[data-choice-custom]");
  const input = wrapper?.querySelector("input");
  if (!wrapper || !input) return;
  const isCustom = select.value === CUSTOM_CHOICE;
  wrapper.classList.toggle("hidden", !isCustom);
  input.required = isCustom && select.name === "titleChoice";
}

async function handlePlanSubmit(form) {
  const data = collectForm(form);
  if (!data.title.trim()) return formError(form, "請輸入計畫名稱。");
  const duration = Number(data.plannedDurationMin || 0);
  if (duration < 0 || duration > 300) return formError(form, "預計時間需介於 0 到 300 分鐘。");
  const existing = data.id ? repository.getState().plans.find((item) => item.id === data.id) : null;
  await repository.savePlan({
    ...(existing || {}), id: data.id || undefined, title: data.title.trim(), activityType: data.activityType,
    scheduledAt: mergeDateAndTime(data.date, data.time), timeZone: "Asia/Taipei",
    plannedDurationMin: duration || null, reminderEnabled: document.querySelector("#plan-reminder")?.getAttribute("aria-checked") === "true",
    status: existing?.status || "planned", completedWorkoutId: existing?.completedWorkoutId || null,
  });
  closeModal();
  showToast(existing ? "計畫已更新" : "計畫已建立", "你可以在運動計畫中查看與調整。", "success");
}

async function handleWorkoutSubmit(form) {
  const data = collectForm(form);
  const title = data.titleChoice === CUSTOM_CHOICE ? data.titleOther.trim() : data.titleChoice;
  const duration = Number(data.durationMin);
  const heart = data.avgHeartRateBpm === "" ? null : Number(data.avgHeartRateBpm);
  const distance = data.distanceKm === "" ? null : Number(data.distanceKm);
  if (!title) return formError(form, data.titleChoice === CUSTOM_CHOICE ? "請填寫自訂訓練名稱。" : "請選擇訓練分類。");
  if (!Number.isFinite(duration) || duration < 1 || duration > 1440) return formError(form, "運動時間需介於 1 到 1440 分鐘。");
  if (heart != null && (!Number.isFinite(heart) || heart < 30 || heart > 240)) return formError(form, "心率請輸入 30 至 240 次/分鐘，或留空。");
  if (distance != null && (!Number.isFinite(distance) || distance < 0)) return formError(form, "距離不得為負值。");
  const exerciseRows = [...form.querySelectorAll("[data-exercise-row]")];
  const exercises = [];
  if (data.activityType === "strength") {
    for (const row of exerciseRows) {
      const nameChoice = row.querySelector('[name="exerciseNameChoice"]').value;
      const name = nameChoice === CUSTOM_CHOICE ? row.querySelector('[name="exerciseNameOther"]').value.trim() : nameChoice;
      const setRows = [...row.querySelectorAll("[data-set-row]")];
      const hasSetValues = setRows.some((setRow) => [...setRow.querySelectorAll("input")].some((input) => input.value !== ""));
      if (!name) {
        if (hasSetValues) return formError(form, "請為已填寫的訓練組輸入動作名稱。");
        continue;
      }
      if (name.length > 80 || setRows.length < 1 || setRows.length > 20) return formError(form, "每個動作需有名稱，且組數需介於 1 到 20 組。");
      const sets = [];
      for (const [index, setRow] of setRows.entries()) {
        const repsInput = setRow.querySelector('[name="exerciseReps"]');
        const weightInput = setRow.querySelector('[name="exerciseWeight"]');
        const reps = Number(repsInput.value);
        const weight = Number(weightInput.value);
        if (!Number.isInteger(reps) || reps < 1 || reps > 200 || weightInput.value === "" || !Number.isFinite(weight) || weight < 0 || weight > 500) return formError(form, `「${name}」第 ${index + 1} 組請填 1–200 次與 0–500 kg 重量。`);
        sets.push({ setNo: index + 1, reps, weightKg: weight });
      }
      exercises.push({ name, sets });
    }
  }
  if (data.activityType === "strength" && !exercises.length) return formError(form, "請至少填寫一個訓練動作；若要記錄跑步或騎乘，請選擇有氧。");
  const existing = data.id ? repository.getState().workouts.find((item) => item.id === data.id) : null;
  await repository.saveWorkout({
    ...(existing || {}), id: data.id || undefined, planId: data.planId || null, activityType: data.activityType,
    title, performedAt: mergeDateAndTime(data.date, data.time), durationMin: duration,
    distanceKm: data.activityType === "cardio" ? distance : null, avgHeartRateBpm: heart,
    notes: data.notes.trim() || null, exercises,
  });
  closeModal();
  showToast(existing ? "訓練紀錄已更新" : "運動已記錄", "歷史紀錄與本週摘要已更新。", "success");
}

async function handleMealSubmit(form) {
  const data = collectForm(form);
  if (!data.name?.trim()) return formError(form, "請輸入食物名稱。");
  const numericFields = ["caloriesKcal", "proteinG", "carbsG", "fatG"];
  for (const field of numericFields) {
    if (!Number.isFinite(Number(data[field])) || Number(data[field]) < 0) return formError(form, "熱量與營養素不得為負值。");
  }
  const mealAt = mergeDateAndTime(data.date, data.time);
  const totals = { caloriesKcal: Number(data.caloriesKcal), proteinG: Number(data.proteinG), carbsG: Number(data.carbsG), fatG: Number(data.fatG) };
  await repository.saveMeal({ mealAt, items: [{ name: data.name.trim(), portionText: data.portionText.trim(), ...totals }], totals, inputMethod: modalState?.payload?.estimated ? "photo" : "manual" });
  closeModal();
  showToast("餐點資料已保存", "只保存你確認後的營養資料，沒有保存原圖。", "success");
}

function downloadData() {
  const file = new Blob([repository.exportData()], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `motionwell-data-${localDate(new Date())}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("資料匯出完成", "備份檔已下載至你的裝置。", "success");
}

function setPendingFile(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    showToast("檔案格式不支援", "請選擇 JPG、PNG 或 WebP 圖片。", "error");
    return;
  }
  clearPendingPhoto();
  pendingMealFile = file;
  pendingMealUrl = URL.createObjectURL(file);
  modalState = { type: "meal-upload", payload: {} };
  render();
}

root.addEventListener("click", async (event) => {
  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    setPage(routeButton.dataset.route);
    return;
  }
  const filterButton = event.target.closest("[data-filter]");
  if (filterButton) {
    recordFilter = filterButton.dataset.filter;
    const grid = document.querySelector("#records-grid");
    if (grid) grid.innerHTML = renderRecordCards(repository.getState().workouts.slice().sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt)));
    root.querySelectorAll("[data-filter]").forEach((node) => node.classList.toggle("active", node.dataset.filter === recordFilter));
    return;
  }
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const { action, id } = actionButton.dataset;
  if (action === "reload-app") { window.location.reload(); return; }
  if (action === "backdrop-close") {
    if (event.target === actionButton) closeModal();
    return;
  }
  if (action === "login") {
    actionButton.disabled = true;
    actionButton.setAttribute("aria-busy", "true");
    try {
      await repository.signIn();
    } catch (error) {
      if (error?.code !== "auth/popup-closed-by-user" && error?.code !== "auth/cancelled-popup-request") {
        showToast("登入失敗", error?.code === "auth/unauthorized-domain" ? "目前無法登入，請確認網路連線或稍後再試。" : "請確認網路連線，或稍後再試。", "error");
      }
    } finally {
      if (actionButton.isConnected) { actionButton.disabled = false; actionButton.removeAttribute("aria-busy"); }
    }
    return;
  }
  if (action === "new-plan") { modalState = { type: "plan", payload: {} }; render(); return; }
  if (action === "plan-on-date") { modalState = { type: "plan", payload: { date: actionButton.dataset.date } }; render(); return; }
  if (action === "plan-at-time") { modalState = { type: "plan", payload: { date: actionButton.dataset.date, time: actionButton.dataset.time } }; render(); return; }
  if (action === "edit-plan") { modalState = { type: "plan", payload: { id } }; render(); return; }
  if (action === "complete-plan") {
    const plan = repository.getState().plans.find((item) => item.id === id);
    if (plan) { modalState = { type: "workout", payload: { planId: plan.id, activityType: plan.activityType } }; render(); }
    return;
  }
  if (action === "delete-plan") { modalState = { type: "confirm", payload: { kind: "plan", id, title: "刪除這項計畫？", message: "刪除後無法復原此項運動計畫。" } }; render(); return; }
  if (action === "plans-view") {
    const view = actionButton.dataset.view;
    if (["day", "week", "month"].includes(view)) { plansView = view; plansPeriodOffset = 0; render(); }
    return;
  }
  if (action === "plans-period-prev") { plansPeriodOffset -= 1; render(); return; }
  if (action === "plans-period-next") { plansPeriodOffset += 1; render(); return; }
  if (action === "plans-period-today") { plansPeriodOffset = 0; render(); return; }
  if (action === "new-workout") { modalState = { type: "workout", payload: {} }; render(); return; }
  if (action === "edit-workout") { modalState = { type: "workout", payload: { id } }; render(); return; }
  if (action === "delete-workout") { modalState = { type: "confirm", payload: { kind: "workout", id, title: "刪除這筆訓練？", message: "刪除後無法復原，若此紀錄完成了計畫，該計畫將恢復為已安排。" } }; render(); return; }
  if (action === "new-meal" || action === "manual-meal") {
    clearPendingPhoto();
    modalState = { type: "meal-edit", payload: { item: { name: "", portionText: "", caloriesKcal: "", proteinG: "", carbsG: "", fatG: "" }, estimated: false } };
    render();
    ["meal-name", "meal-portionText", "meal-caloriesKcal"].forEach((selector) => document.querySelector(`#${selector}`)?.setAttribute("placeholder", selector === "meal-name" ? "例如：鮭魚飯" : ""));
    return;
  }
  if (action === "delete-meal") { modalState = { type: "confirm", payload: { kind: "meal", id, title: "刪除這筆餐點？", message: "刪除後無法復原此筆營養資料。" } }; render(); return; }
  if (action === "choose-meal-photo") { document.querySelector("#meal-file")?.click(); return; }
  if (action === "choose-modal-photo") { document.querySelector("#modal-meal-file")?.click(); return; }
  if (action === "remove-pending-photo") { clearPendingPhoto(); modalState = { type: "meal-upload", payload: {} }; render(); return; }
  if (action === "manual-from-photo") { clearPendingPhoto(); modalState = { type: "meal-edit", payload: { item: { name: "", portionText: "", caloriesKcal: "", proteinG: "", carbsG: "", fatG: "" }, estimated: false } }; render(); return; }
  if (action === "analyze-meal") { await analyzePendingMeal(); return; }
  if (action === "generate-report") { await generateReport(); return; }
  if (action === "nutrition-ai-summary") { await generateNutritionSummary(); return; }
  if (action === "nutrition-period") { nutritionSummaryPeriod = actionButton.dataset.period === "week" ? "week" : "day"; nutritionAiResult = null; render(); return; }
  if (action === "toggle-meal-day") {
    try { await repository.saveMealDayStatus(actionButton.dataset.date, actionButton.dataset.complete === "true"); nutritionAiResult = null; render(); showToast("飲食記錄狀態已更新", "AI 攝取比較只會使用你標記完整的日期。", "success"); }
    catch (error) { showToast("無法更新完整記錄日", friendlyError(error, "請重新登入或稍後再試。"), "error"); }
    return;
  }
  if (action === "select-decoration") { selectedGardenDecorationId = id; render(); return; }
  if (action === "download-garden") { downloadGardenSnapshot(); return; }
  if (action === "claim-decoration") {
    const state = repository.getState();
    const totalMinutes = state.workouts.reduce((sum, item) => sum + Math.max(0, Number(item.durationMin) || 0), 0);
    const available = getDecorationStatus(totalMinutes, state.gardenUnlocks.map((item) => item.id || item.catalogId), state).find((item) => item.id === id);
    if (!available?.available) { showToast("尚未達成解鎖條件", "累積運動分鐘或完成節日任務後即可解鎖。", "info"); return; }
    try { const decoration = GARDEN_DECORATIONS.find((item) => item.id === id); await repository.claimGardenDecoration(decoration); render(); showToast("花園裝飾已解鎖", "累積分鐘不會扣除，可隨時佈置。", "success"); }
    catch (error) { showToast("裝飾解鎖失敗", friendlyError(error, "目前無法完成操作，請稍後再試。"), "error"); }
    return;
  }
  if (action === "place-garden") {
    if (event.target.closest("[data-garden-item]")) return;
    if (!selectedGardenDecorationId) { showToast("先選擇一項裝飾", "從花園裝飾清單選擇已解鎖的物件。", "info"); return; }
    if ((repository.getState().gardenScene?.items || []).length >= 30) { showToast("花園空間已滿", "目前最多可擺放 30 件裝飾。", "info"); return; }
    const canvas = actionButton;
    const rect = canvas.getBoundingClientRect();
    const scene = placeDecoration(repository.getState().gardenScene, selectedGardenDecorationId, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    try { await repository.saveGardenScene(scene); selectedGardenDecorationId = null; render(); showToast("已佈置花園", "你可以拖曳物件調整位置。", "success"); }
    catch (error) { showToast("花園未能儲存", friendlyError(error, "目前無法完成操作，請稍後再試。"), "error"); }
    return;
  }
  if (action === "remove-garden-item") {
    if (Date.now() - gardenDraggedAt < 500) return;
    const items = repository.getState().gardenScene.items.filter((item) => item.instanceId !== id);
    try { await repository.saveGardenScene({ items }); render(); } catch (error) { showToast("無法移除裝飾", friendlyError(error, "目前無法完成操作，請稍後再試。"), "error"); }
    return;
  }
  if (action === "seed-demo-workouts") {
    modalState = { type: "confirm", payload: { kind: "seed-demo-workouts" } };
    render();
    return;
  }
  if (action === "report-week-prev") { reportWeekOffset -= 1; render(); return; }
  if (action === "report-week-next") { reportWeekOffset = Math.min(0, reportWeekOffset + 1); render(); return; }
  if (action === "report-week-today") { reportWeekOffset = 0; render(); return; }
  if (action === "report-period") { reportPeriod = ["week", "month", "year"].includes(actionButton.dataset.period) ? actionButton.dataset.period : "week"; reportPeriodOffset = 0; render(); return; }
  if (action === "report-period-prev") { reportPeriodOffset -= 1; render(); return; }
  if (action === "report-period-next") { reportPeriodOffset = Math.min(0, reportPeriodOffset + 1); render(); return; }
  if (action === "report-period-today") { reportPeriodOffset = 0; render(); return; }
  if (action === "close-modal") { closeModal(); return; }
  if (action === "accept-consent") {
    const next = actionButton.dataset.next;
    try {
      if (next === "nutrition") await repository.updateProfile({ aiNutritionConsentAt: new Date().toISOString() });
      else await repository.updateProfile({ aiConsentAt: new Date().toISOString() });
    } catch (error) {
      showToast("同意未能保存", friendlyError(error, "目前無法完成操作，請稍後再試。"), "error");
      return;
    }
    if (next === "meal") modalState = { type: "meal-upload", payload: {} };
    else { modalState = null; render(); if (next === "report") { await generateReport(); return; } }
    render();
    if (next === "meal") await analyzePendingMeal();
    if (next === "nutrition") await generateNutritionSummary();
    return;
  }
  if (action === "show-nutrition-consent") { modalState = { type: "consent", payload: { next: "nutrition" } }; render(); return; }
  if (action === "show-consent") { modalState = { type: "consent", payload: {} }; render(); return; }
  if (action === "revoke-consent") {
    modalState = { type: "confirm", payload: { kind: "revoke-consent", title: "撤回 AI 使用同意？", message: "撤回後，需再次同意才能使用AI 功能；手動輸入仍可使用。" } };
    render(); return;
  }
  if (action === "revoke-nutrition-consent") {
    modalState = { type: "confirm", payload: { kind: "revoke-nutrition-consent", title: "撤回飲食 AI 摘要同意？", message: "撤回後不會再將營養摘要傳送至 AI。原有飲食紀錄不受影響。" } };
    render(); return;
  }
  if (action === "reauth-delete-account") {
    actionButton.disabled = true;
    actionButton.setAttribute("aria-busy", "true");
    try {
      await repository.reauthenticate();
      modalState = { type: "confirm", payload: { kind: "delete-account-final" } };
      render();
    } catch (error) {
      const cancelled = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error?.code);
      showToast(cancelled ? "驗證已取消" : "驗證失敗", cancelled ? "尚未刪除任何資料。" : error?.code === "auth/unauthorized-domain" ? "目前無法登入，請確認網路連線或稍後再試。" : "Google 身分未能重新驗證，資料尚未刪除。請確認登入狀態後重試。", cancelled ? "info" : "error");
    } finally {
      if (actionButton.isConnected) { actionButton.disabled = false; actionButton.removeAttribute("aria-busy"); }
    }
    return;
  }
  if (action === "confirm-delete") {
    const payload = modalState?.payload || {};
    try {
      if (payload.kind === "seed-demo-workouts") {
        const result = await repository.seedDemoWorkouts();
        reportWeekOffset = -1;
        reportPeriod = "week";
        reportPeriodOffset = -1;
        modalState = null;
        render();
        showToast(result.added ? "示範紀錄已加入" : "示範紀錄已存在", result.added ? `新增 ${result.added} 筆示範紀錄；本週趨勢已切換至上週。` : "示範紀錄已在你的帳戶中。", result.added ? "success" : "info");
        return;
      }
      if (payload.kind === "plan") await repository.deletePlan(payload.id);
      else if (payload.kind === "workout") await repository.deleteWorkout(payload.id);
      else if (payload.kind === "meal") await repository.deleteMeal(payload.id);
      else if (payload.kind === "revoke-consent") await repository.updateProfile({ aiConsentAt: null });
      else if (payload.kind === "revoke-nutrition-consent") { await repository.updateProfile({ aiNutritionConsentAt: null }); nutritionAiResult = null; }
      else if (payload.kind === "delete-account-final") {
        await repository.deleteAllData();
        currentPage = "home";
        if (window.location.hash !== "#home") window.location.hash = "home";
        modalState = null;
        render();
        showToast("帳戶資料已刪除", "個人資料與紀錄已永久清除。", "success");
        return;
      }
    } catch (error) {
      const message = error?.code === "permission-denied"
        ? `${error.demoWorkoutTitle ? `示範紀錄「${error.demoWorkoutTitle}」：` : ""}目前無法完成這項操作，請重新整理頁面後再試。`
        : friendlyError(error, "資料暫時無法更新，請稍後再試。");
      showToast(payload.kind === "seed-demo-workouts" ? "示範紀錄未能加入" : "操作失敗", message, "error");
      return;
    }
    modalState = null; render(); showToast(payload.kind === "revoke-consent" ? "已撤回 AI 使用同意" : "資料已刪除", payload.kind === "revoke-consent" ? "你仍可手動輸入訓練與餐點資料。" : "清單與摘要已更新。", "success"); return;
  }
  if (action === "export-data") { downloadData(); return; }
  if (action === "logout") {
    try {
      await repository.signOut();
      currentPage = "home";
      if (window.location.hash !== "#home") window.location.hash = "home";
      render();
      showToast("已登出", "你的資料仍保留在帳戶中。", "info");
    } catch (error) { showToast("登出失敗", friendlyError(error, "目前無法完成操作，請稍後再試。"), "error"); }
    return;
  }
  if (action === "delete-account") { modalState = { type: "confirm", payload: { kind: "delete-account" } }; render(); return; }
  if (action === "settings-scroll") { document.getElementById(actionButton.dataset.target)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (action === "add-exercise") {
    const list = document.querySelector("#exercise-list");
    if (list && list.querySelectorAll("[data-exercise-row]").length >= 8) { showToast("已達動作上限", "單筆訓練最多記錄 8 個動作。", "info"); return; }
    if (list) list.insertAdjacentHTML("beforeend", renderExerciseEditor({ name: "", sets: [{ setNo: 1, reps: "", weightKg: "" }] }));
    return;
  }
  if (action === "remove-exercise") { actionButton.closest("[data-exercise-row]")?.remove(); return; }
  if (action === "add-set") {
    const row = actionButton.closest("[data-exercise-row]");
    const list = row?.querySelector(".exercise-set-list");
    if (!list) return;
    const count = list.querySelectorAll("[data-set-row]").length;
    if (count >= 20) { showToast("已達組數上限", "每個動作最多記錄 20 組。", "info"); return; }
    list.insertAdjacentHTML("beforeend", renderExerciseSet({ setNo: count + 1, reps: "", weightKg: "" }, count));
    return;
  }
  if (action === "remove-set") {
    const list = actionButton.closest(".exercise-set-list");
    if (!list) return;
    if (list.querySelectorAll("[data-set-row]").length <= 1) { showToast("至少保留一組", "每個訓練動作至少需要一組資料。", "info"); return; }
    actionButton.closest("[data-set-row]")?.remove();
    [...list.querySelectorAll("[data-set-row]")].forEach((row, index) => {
      row.querySelector("[data-set-number]").textContent = `第 ${index + 1} 組`;
      row.querySelector('[name="exerciseReps"]').setAttribute("aria-label", `第 ${index + 1} 組次數`);
      row.querySelector('[name="exerciseWeight"]').setAttribute("aria-label", `第 ${index + 1} 組重量公斤`);
      row.querySelector('[data-action="remove-set"]').setAttribute("aria-label", `移除第 ${index + 1} 組`);
    });
    return;
  }
});

root.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const formId = form.getAttribute("id");
  try {
  if (formId === "setup-form") {
    const values = collectForm(form);
    if (!values.primaryGoal || !values.weeklyTargetSessions) return;
    await repository.completeSetup(values);
    currentPage = "home";
    if (window.location.hash !== "#home") window.location.hash = "home";
    render();
    showToast("目標已設定", "你可以隨時在帳號與設定中調整。", "success");
    checkReminders();
  } else if (formId === "plan-form") await handlePlanSubmit(form);
  else if (formId === "workout-form") await handleWorkoutSubmit(form);
  else if (formId === "meal-form") await handleMealSubmit(form);
  else if (formId === "profile-form") {
    const values = collectForm(form);
    if (!values.displayName.trim()) return formError(form, "顯示名稱不可空白。");
    await repository.updateProfile({ displayName: values.displayName.trim(), primaryGoal: values.primaryGoal, weeklyTargetSessions: Number(values.weeklyTargetSessions), ageYears: values.ageYears === "" ? null : Number(values.ageYears), heightCm: values.heightCm === "" ? null : Number(values.heightCm), currentWeightKg: values.currentWeightKg === "" ? null : Number(values.currentWeightKg), energyFormulaCoefficient: values.energyFormulaCoefficient || null, activityLevel: values.activityLevel || null });
    render();
    showToast("個人設定已儲存", "首頁目標與摘要將依新設定更新。", "success");
  }
  } catch (error) {
    const message = error?.code === "permission-denied"
      ? "目前無法儲存設定，請重新整理頁面後再試。"
      : friendlyError(error, "資料暫時無法儲存，請確認網路連線後再試。");
    console.warn("MotionWell save failed", { formId, code: error?.code || "unknown" });
    if (form.isConnected) formError(form, message);
    else showToast("資料儲存失敗", message, "error");
  }
});

root.addEventListener("change", (event) => {
  if (event.target.matches("#workout-type")) setExerciseTypeVisibility(event.target.value);
  if (event.target.matches("[data-choice-selector]")) syncCustomChoice(event.target);
  if (event.target.matches("#meal-file, #modal-meal-file")) setPendingFile(event.target.files?.[0]);
});

root.addEventListener("input", (event) => {
  if (event.target.matches("#record-search")) {
    recordQuery = event.target.value;
    const grid = document.querySelector("#records-grid");
    if (grid) grid.innerHTML = renderRecordCards(repository.getState().workouts.slice().sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt)));
  }
});

root.addEventListener("pointerdown", (event) => {
  const item = event.target.closest("[data-garden-item]");
  const canvas = item?.closest("#garden-canvas");
  if (!item || !canvas || event.button > 0) return;
  gardenDrag = { id: item.dataset.gardenItem, element: item, canvas, startX: event.clientX, startY: event.clientY, moved: false };
  item.setPointerCapture?.(event.pointerId);
});

root.addEventListener("pointermove", (event) => {
  if (!gardenDrag) return;
  const rect = gardenDrag.canvas.getBoundingClientRect();
  const x = Math.max(0.04, Math.min(0.96, (event.clientX - rect.left) / rect.width));
  const y = Math.max(0.12, Math.min(0.94, (event.clientY - rect.top) / rect.height));
  if (Math.hypot(event.clientX - gardenDrag.startX, event.clientY - gardenDrag.startY) > 4) gardenDrag.moved = true;
  if (gardenDrag.moved) { gardenDrag.element.style.left = `${x * 100}%`; gardenDrag.element.style.top = `${y * 100}%`; }
});

root.addEventListener("pointerup", async () => {
  if (!gardenDrag) return;
  const drag = gardenDrag;
  gardenDrag = null;
  if (!drag.moved) return;
  gardenDraggedAt = Date.now();
  const rect = drag.canvas.getBoundingClientRect();
  const x = Math.max(0.04, Math.min(0.96, parseFloat(drag.element.style.left) / 100));
  const y = Math.max(0.12, Math.min(0.94, parseFloat(drag.element.style.top) / 100));
  const items = repository.getState().gardenScene.items.map((item) => item.instanceId === drag.id ? { ...item, x, y } : item);
  try { await repository.saveGardenScene({ items }); }
  catch (error) { showToast("花園位置未能儲存", friendlyError(error, "目前無法完成操作，請稍後再試。"), "error"); render(); }
});

root.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modalState) closeModal();
});

root.addEventListener("click", (event) => {
  const toggle = event.target.closest("#plan-reminder");
  if (toggle) toggle.setAttribute("aria-checked", toggle.getAttribute("aria-checked") === "true" ? "false" : "true");
});

function init() {
  if (!VALID_PAGES.has(window.location.hash.replace(/^#/, ""))) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#home`);
  render();
  repository.observeAuth(({ error }) => {
    authLoadError = error;
    authReady = true;
    render();
    window.__motionwellAppReady = true;
    if (!error && repository.isAuthenticated() && repository.getState().profile.setupComplete) checkReminders();
  });
  if (reminderTimer) window.clearInterval(reminderTimer);
  reminderTimer = window.setInterval(checkReminders, 60_000);
}

window.addEventListener("hashchange", () => {
  const nextPage = pageFromHash();
  if (nextPage === currentPage) return;
  currentPage = nextPage;
  modalState = null;
  clearPendingPhoto();
  render();
  if (nextPage === "home" || nextPage === "plans") checkReminders();
});

init();
