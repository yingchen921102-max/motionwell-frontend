import { repository, localDate, atLocalTime } from "./repository.js";
import { mockAI, MockAIError } from "./mock-ai.js";
import {
  ACTIVITY_LABELS, GOALS, STATUS_LABELS, WEEKDAY_NAMES, compareWeeks, formatDate, formatLongDate,
  formatNumber, formatTime, formatWeekRange, getGreeting, getTodayPlans, getWeekView, localDateKey,
  mealTotals, plansForWeek, startOfWeek, summarizeWeek, totalWorkoutSets, workoutsForWeek,
} from "./logic.js";

const root = document.querySelector("#app");
const toastRegion = document.querySelector("#toast-region");
const VALID_PAGES = new Set(["home", "plans", "records", "meals", "reports", "settings"]);
function pageFromHash() {
  const page = window.location.hash.replace(/^#/, "");
  return VALID_PAGES.has(page) ? page : "home";
}
let currentPage = pageFromHash();
let plansWeekOffset = 0;
let reportWeekOffset = 0;
let recordFilter = "all";
let recordQuery = "";
let modalState = null;
let pendingMealFile = null;
let pendingMealUrl = null;
let aiBusy = false;
let reminderTimer = null;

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

function button(label, action, opts = {}) {
  const type = opts.type ?? "btn";
  const iconHTML = opts.icon ? icon(opts.icon) : "";
  return `<button class="${type} ${opts.className ?? ""}" type="button" data-action="${action}" ${opts.attrs ?? ""}>${iconHTML}${esc(label)}</button>`;
}

function navItems() {
  return [
    ["home", "首頁", "home"],
    ["plans", "每週計畫", "calendar"],
    ["records", "訓練紀錄", "activity"],
    ["meals", "餐點分析", "meal"],
    ["reports", "每週回顧", "chart"],
  ];
}

function renderLogin() {
  return `<main class="login-page">
    <section class="login-art">
      <div class="login-brand"><span class="brand-mark">${icon("activity")}</span><span><span class="brand-title">動見 MotionWell</span><span class="brand-subtitle" style="display:block">Move with meaning</span></span></div>
      <div class="login-copy"><div class="eyebrow">YOUR PERSONAL WELLNESS SPACE</div><h1>讓每一次<br>運動，都看得見。</h1><p>把訓練、飲食與每週進步收進同一個地方，慢慢走出屬於自己的節奏。</p><div class="login-quote">「進步不必很快，只要每一步都記得。」</div></div>
      <div class="login-foot">課程前端原型 · 模擬 Google 登入</div>
    </section>
    <section class="login-panel"><div class="login-card"><div class="eyebrow">WELCOME BACK</div><h2>登入動見</h2><p>使用 Google 帳戶開始管理你的運動日常。</p><button class="google-button" type="button" data-action="login"><span class="google-g">G</span>以 Google 帳戶繼續</button><div class="login-disclaimer">${icon("info")}<span>目前為前端展示版本，登入與資料皆為此瀏覽器內的模擬功能，不會連接 Google 或 Firebase。</span></div><div class="login-footer">繼續即表示你了解本版本的模擬資料用途。</div></div></section>
  </main>`;
}

function renderOnboarding(state) {
  const goal = state.profile.primaryGoal || "habit";
  const target = state.profile.weeklyTargetSessions || 4;
  const goalCards = Object.entries(GOALS).map(([key, item]) => `<label class="goal-choice"><input type="radio" name="primaryGoal" value="${key}" ${goal === key ? "checked" : ""}><span class="goal-choice-icon">${icon(key === "habit" ? "calendar" : key === "strength" ? "dumbbell" : "heart")}</span><strong>${esc(item.label)}</strong><small>${esc(item.description)}</small></label>`).join("");
  const targetOptions = [2, 3, 4, 5, 6].map((value) => `<label class="radio-option"><input type="radio" name="weeklyTargetSessions" value="${value}" ${Number(target) === value ? "checked" : ""}>每週 ${value} 次</label>`).join("");
  return `<main class="onboarding-wrap"><form class="onboarding-card" id="setup-form"><div class="progress-line"><span></span></div><div class="eyebrow">A GOOD START</div><h1>先設定你的運動方向</h1><p>從最想照顧的目標開始。你可以隨時在設定中調整。</p><div class="field"><label>目前最想達成的目標</label><div class="goal-choices">${goalCards}</div></div><div class="field"><label>每週希望運動幾次</label><div class="radio-row">${targetOptions}</div><span class="field-hint">這是你的每週參考目標，不是硬性要求。</span></div><div class="onboarding-actions"><span class="tiny">時區預設 Asia/Taipei</span><button class="btn btn-primary" type="submit">開始使用 ${icon("chevron")}</button></div></form></main>`;
}

function renderSidebar(state) {
  const completed = summarizeWeek(state, getWeekView()).activityCount;
  const target = Number(state.profile.weeklyTargetSessions || 4);
  const percent = Math.min(100, Math.round((completed / target) * 100));
  const links = navItems().map(([page, label, symbol]) => `<button class="nav-link ${currentPage === page ? "active" : ""}" data-route="${page}" type="button">${icon(symbol)}<span>${label}</span></button>`).join("");
  return `<aside class="sidebar"><div class="brand"><span class="brand-mark">${icon("activity")}</span><span><span class="brand-title">動見 MotionWell</span><span class="brand-subtitle" style="display:block">Move with meaning</span></span></div><div class="nav-caption">你的健康空間</div><nav class="nav-list" aria-label="主要導覽">${links}<button class="nav-link ${currentPage === "settings" ? "active" : ""}" data-route="settings" type="button">${icon("settings")}<span>帳號與設定</span></button></nav><div class="sidebar-spacer"></div><div class="sidebar-goal"><div class="sidebar-goal-top"><span>本週運動目標</span><span>${percent}%</span></div><div class="sidebar-goal-title">${completed} / ${target} 次完成</div><p>${completed >= target ? "本週目標已達成，做得很好。" : `再完成 ${target - completed} 次，達成這週的目標。`}</p><div class="goal-mini-track"><span style="width:${percent}%"></span></div></div><div class="sidebar-profile"><span class="avatar">${esc(initials(state.profile.displayName))}</span><span class="profile-copy"><span class="profile-name">${esc(state.profile.displayName)}</span><span class="profile-email">${esc(state.profile.email)}</span></span><button class="icon-button" data-route="settings" title="帳號與設定" aria-label="帳號與設定">${icon("settings")}</button></div></aside>`;
}

function renderMobileNav() {
  const mobileItems = [["home", "首頁", "home"], ["plans", "計畫", "calendar"], ["records", "紀錄", "activity"], ["meals", "餐點", "meal"], ["reports", "回顧", "chart"]];
  return `<nav class="mobile-nav" aria-label="手機版導覽">${mobileItems.map(([page, label, symbol]) => `<button type="button" data-route="${page}" class="${currentPage === page ? "active" : ""}">${icon(symbol)}<span>${label}</span></button>`).join("")}</nav>`;
}

function renderTopbar() {
  const labels = { home: "首頁", plans: "每週計畫", records: "訓練紀錄", meals: "餐點分析", reports: "每週回顧", settings: "帳號與設定" };
  return `<header class="topbar"><div class="breadcrumb">動見 <span aria-hidden="true">/</span> <strong>${labels[currentPage] || "首頁"}</strong></div><div class="top-actions"><span class="today-chip">${icon("calendar")}${formatLongDate(new Date())}</span><span class="top-divider"></span><button class="icon-button" type="button" data-route="settings" aria-label="開啟帳號與設定" title="帳號與設定"><span class="avatar" style="width:32px;height:32px">${esc(initials(repository.getState().profile.displayName))}</span></button></div></header>`;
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
  return `<div class="app-shell">${renderSidebar(state)}<div class="main-column">${renderTopbar()}<main class="content-wrap">${renderPage(state)}</main></div>${renderMobileNav()}${modalState ? renderModal(state) : ""}</div>`;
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
  const recentList = latestWorkouts.length ? `<div class="list-stack">${latestWorkouts.map((item) => `<div class="list-row"><span class="plan-symbol ${item.activityType === "cardio" ? "orange" : ""}" style="width:38px;height:38px">${icon(item.activityType === "cardio" ? "run" : "dumbbell")}</span><div class="list-row-body"><p class="list-row-title">${esc(item.title)}</p><div class="list-row-meta">${formatDate(item.performedAt)} · ${ACTIVITY_LABELS[item.activityType]} · ${item.durationMin} 分鐘</div></div><span class="list-row-end">${item.avgHeartRateBpm ? `${item.avgHeartRateBpm} bpm` : ""}</span></div>`).join("")}</div>` : emptyState("目前還沒有訓練紀錄", "記下第一次運動，開始看見自己的變化。", "activity", "new-workout", "新增運動");
  return `<div class="welcome-row"><div><div class="eyebrow">YOUR WEEK, IN MOTION</div><h1>${getGreeting()}，${esc(firstName)}</h1><p class="welcome-note">把今天的節奏，留給更好的自己。</p></div><button class="icon-button" type="button" data-route="settings" aria-label="帳號與設定"><span class="avatar" style="width:48px;height:48px;font-size:15px">${esc(initials(state.profile.displayName))}</span></button></div>
    <div class="home-grid"><section class="home-main">
      <section class="target-card"><div><div class="target-kicker">本週運動目標</div><div class="target-value"><strong>${stats.current.activityCount}</strong><span>/ ${target} 次</span></div><p class="target-caption">${remaining ? `再完成 ${remaining} 次，達成本週目標。` : "本週目標已達成，做得很好。"}</p></div><div class="target-side"><div class="ring" style="--progress:${progress}%"><span>${progress}%</span></div><div class="ring-label">目標進度</div></div></section>
      <section class="card card-pad"><div class="section-title"><div><h2>今天的安排</h2><p>${formatDate(new Date(), { month: "long", day: "numeric", weekday: "long" })}</p></div><button class="inline-link" data-route="plans" type="button">查看計畫 ${icon("chevron")}</button></div><div class="list-stack">${planCards}</div></section>
      <section class="card chart-card"><div class="chart-head"><div><div class="section-title" style="margin-bottom:0"><div><h2>本週活動</h2><p>每週運動分鐘數</p></div></div><div class="chart-metric"><strong>${stats.current.totalMinutes}</strong><span>分鐘</span></div></div><div class="trend">${stats.difference >= 0 ? "↗" : "↘"} ${stats.difference >= 0 ? "+" : ""}${stats.difference} 分鐘</div></div><div class="bars">${weekdayBars}</div></section>
      <div class="quick-actions"><button class="quick-card" type="button" data-action="new-workout">${`<span class="plan-symbol">${icon("plus")}</span>`}<span><strong>快速記錄運動</strong><small>完成後，記下今天的訓練</small></span>${icon("chevron")}</button><button class="quick-card" type="button" data-action="new-meal">${`<span class="plan-symbol orange">${icon("meal")}</span>`}<span><strong>記錄一餐</strong><small>拍照估算或手動輸入</small></span>${icon("chevron")}</button></div>
    </section><aside class="home-aside">
      <section class="card card-pad"><div class="section-title"><div><h2>本週摘要</h2><p>${formatWeekRange(week)}</p></div><span class="tag">目標 ${target} 次</span></div><div class="stat-tiles"><div class="stat-tile"><div class="stat-label">運動次數</div><div class="stat-number">${stats.current.activityCount}<small>次</small></div></div><div class="stat-tile"><div class="stat-label">運動時間</div><div class="stat-number">${stats.current.totalMinutes}<small>分鐘</small></div></div><div class="stat-tile"><div class="stat-label">平均心率</div><div class="stat-number">${stats.current.avgHeartRateBpm ?? "—"}<small>${stats.current.avgHeartRateBpm ? "bpm" : ""}</small></div></div></div></section>
      <section class="card card-pad"><div class="section-title"><div><h2>最近訓練</h2><p>持續記錄，你會看見改變</p></div><button class="inline-link" data-route="records" type="button">全部 ${icon("chevron")}</button></div>${recentList}</section>
      <div class="disclaimer">${icon("info")}<span>心率為手動紀錄資訊；運動管理不取代醫療建議。</span></div>
    </aside></div>`;
}

function renderPlans(state) {
  const week = getWeekView(plansWeekOffset);
  const plans = plansForWeek(state.plans, week);
  const weekdayTiles = week.days.map((day, index) => {
    const count = plans.filter((plan) => localDateKey(plan.scheduledAt) === day.key && plan.status !== "cancelled").length;
    return `<div class="weekday ${day.key === localDateKey(new Date()) ? "today" : ""}"><div class="weekday-name">${WEEKDAY_NAMES[index]}</div><div class="weekday-date">${day.dayNumber}</div><div class="weekday-count">${count ? `${count} 項安排` : "—"}</div></div>`;
  }).join("");
  const planRows = plans.length ? `<div class="plan-list">${plans.map((plan) => {
    const date = new Date(plan.scheduledAt);
    const statusTag = plan.status === "completed" ? "tag" : plan.status === "skipped" ? "tag gray" : plan.status === "cancelled" ? "tag red" : "tag blue";
    return `<article class="plan-row"><div class="plan-date-block"><strong>${date.getDate()} 日</strong><span>${WEEKDAY_NAMES[(date.getDay() + 6) % 7]} · ${formatTime(plan.scheduledAt)}</span></div><div class="plan-row-content"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h3 class="plan-row-title">${esc(plan.title)}</h3><span class="${statusTag}">${STATUS_LABELS[plan.status] || STATUS_LABELS.planned}</span></div><div class="plan-row-meta"><span>${ACTIVITY_LABELS[plan.activityType]}</span><span>${plan.plannedDurationMin || "—"} 分鐘</span><span>提醒 ${plan.reminderEnabled ? "開啟" : "關閉"}</span></div></div><div class="plan-row-actions">${plan.status === "planned" ? `<button class="icon-button" type="button" data-action="complete-plan" data-id="${plan.id}" title="完成並記錄" aria-label="完成並記錄">${icon("check")}</button>` : ""}<button class="icon-button" type="button" data-action="edit-plan" data-id="${plan.id}" title="編輯計畫" aria-label="編輯計畫">${icon("edit")}</button><button class="icon-button" type="button" data-action="delete-plan" data-id="${plan.id}" title="刪除計畫" aria-label="刪除計畫">${icon("trash")}</button></div></article>`;
  }).join("")}</div>` : emptyState("這週還沒有計畫", "安排一次容易完成的活動，讓運動融入日常。", "calendar", "new-plan", "建立本週計畫");
  return `<div class="page-head"><div><div class="eyebrow">MAKE ROOM FOR MOVEMENT</div><h1>每週計畫</h1><p class="page-subtitle">由你安排適合的時間，提醒只會在網站開啟期間顯示。</p></div><div class="head-actions">${button("新增計畫", "new-plan", { className: "btn-primary", icon: "plus" })}</div></div>
    <section class="card card-pad"><div class="section-title"><div><h2>你的運動週曆</h2><p>點選日期後建立訓練安排</p></div><div class="week-toolbar"><button class="icon-button" type="button" data-action="plans-week-prev" aria-label="前一週">${icon("left")}</button><div class="week-label">${formatWeekRange(week)}</div><button class="icon-button" type="button" data-action="plans-week-next" aria-label="下一週">${icon("right")}</button>${plansWeekOffset !== 0 ? button("回到本週", "plans-week-today", { className: "btn-small" }) : ""}</div></div><div class="weekdays">${weekdayTiles}</div></section>
    <section class="card card-pad" style="margin-top:18px"><div class="section-title"><div><h2>本週安排</h2><p>${plans.length} 項計畫</p></div><span class="tag">提醒僅限網站開啟時</span></div>${planRows}</section>`;
}

function renderRecords(state) {
  const week = getWeekView();
  const summary = summarizeWeek(state, week);
  const items = [...state.workouts].sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt));
  return `<div class="page-head"><div><div class="eyebrow">TRAINING HISTORY</div><h1>訓練紀錄</h1><p class="page-subtitle">把每一次訓練的時間、組數、距離與心率留存下來。</p></div><div class="head-actions">${button("新增運動紀錄", "new-workout", { className: "btn-primary", icon: "plus" })}</div></div>
    <div class="grid grid-3" style="margin-bottom:18px"><div class="card card-pad"><div class="stat-label">本週運動次數</div><div class="stat-number">${summary.activityCount}<small>次</small></div></div><div class="card card-pad"><div class="stat-label">本週訓練時間</div><div class="stat-number">${summary.totalMinutes}<small>分鐘</small></div></div><div class="card card-pad"><div class="stat-label">本週平均心率</div><div class="stat-number">${summary.avgHeartRateBpm ?? "—"}<small>${summary.avgHeartRateBpm ? "bpm" : ""}</small></div></div></div>
    <section class="card card-pad"><div class="section-title"><div><h2>所有紀錄</h2><p>心率為選填的手動輸入資料。</p></div><span class="tag gray">${items.length} 筆紀錄</span></div><div class="filter-row"><button class="filter-chip ${recordFilter === "all" ? "active" : ""}" data-filter="all" type="button">全部</button><button class="filter-chip ${recordFilter === "strength" ? "active" : ""}" data-filter="strength" type="button">重訓</button><button class="filter-chip ${recordFilter === "cardio" ? "active" : ""}" data-filter="cardio" type="button">有氧</button><label class="searchbox">${icon("search")}<input type="search" id="record-search" placeholder="搜尋訓練名稱" value="${esc(recordQuery)}" aria-label="搜尋訓練名稱"></label></div><div id="records-grid">${renderRecordCards(items)}</div></section>`;
}

function renderRecordCards(items) {
  const filtered = items.filter((item) => (recordFilter === "all" || item.activityType === recordFilter) && item.title.toLowerCase().includes(recordQuery.trim().toLowerCase()));
  if (!filtered.length) return emptyState("找不到訓練紀錄", recordQuery || recordFilter !== "all" ? "試試其他搜尋文字或紀錄類型。" : "新增第一筆訓練，開始累積自己的變化。", "activity", "new-workout", "新增運動紀錄");
  return `<div class="grid grid-2">${filtered.map((workout) => {
    const details = workout.activityType === "strength" ? `${workout.exercises?.length || 0} 個動作 · ${totalWorkoutSets(workout)} 組` : `${workout.distanceKm ? `${workout.distanceKm} km · ` : ""}${workout.durationMin} 分鐘`;
    return `<article class="card record-card"><div class="record-top"><span class="plan-symbol ${workout.activityType === "cardio" ? "orange" : ""}">${icon(workout.activityType === "cardio" ? "run" : "dumbbell")}</span><div class="record-body"><h3>${esc(workout.title)}</h3><p>${formatLongDate(workout.performedAt)} · ${ACTIVITY_LABELS[workout.activityType]}</p></div><span class="tag">${workout.activityType === "strength" ? "重訓" : "有氧"}</span></div><div class="record-stats"><span>訓練內容<strong>${details}</strong></span><span>平均心率<strong>${workout.avgHeartRateBpm ? `${workout.avgHeartRateBpm} bpm` : "未記錄"}</strong></span></div>${workout.notes ? `<p class="tiny" style="margin:11px 0 0">${esc(workout.notes)}</p>` : ""}<div class="record-card-actions"><button class="btn btn-small btn-quiet" data-action="edit-workout" data-id="${workout.id}" type="button">${icon("edit")}編輯</button><button class="btn btn-small btn-quiet" data-action="delete-workout" data-id="${workout.id}" type="button">${icon("trash")}刪除</button></div></article>`;
  }).join("")}</div>`;
}

function renderMeals(state) {
  const week = getWeekView();
  const meals = state.meals.slice().sort((a, b) => new Date(b.mealAt) - new Date(a.mealAt));
  const weeklyMeals = meals.filter((meal) => meal.mealAt && localDateKey(meal.mealAt) >= week.startKey && localDateKey(meal.mealAt) <= week.endKey);
  const totalKcal = weeklyMeals.reduce((sum, meal) => sum + Number(meal.totals?.caloriesKcal ?? mealTotals(meal).caloriesKcal), 0);
  const uploadCard = `<section class="card card-pad"><div class="section-title"><div><h2>新增餐點</h2><p>照片僅供本次模擬辨識，不會儲存原圖。</p></div><span class="tag orange">AI 估算</span></div><div class="upload-zone" id="upload-zone"><div><span class="upload-zone-icon">${icon("upload")}</span><h3>選擇一張餐點照片</h3><p>JPG、PNG 或 WebP，最大 8 MB。辨識結果為估算值，儲存前可自行確認與修改。</p><input class="hidden" id="meal-file" type="file" accept="image/png,image/jpeg,image/webp"><button class="btn btn-primary btn-small" type="button" data-action="choose-meal-photo">${icon("upload")}選擇照片</button></div></div><div class="divider" style="margin:17px 0"></div><button class="btn btn-block" type="button" data-action="manual-meal">${icon("plus")}手動輸入餐點</button></section>`;
  const savedMeals = meals.length ? `<div class="list-stack">${meals.map((meal) => `<div class="meal-record"><div><p class="meal-record-name">${esc(meal.items?.map((item) => item.name).join("、") || "餐點紀錄")}</p><div class="meal-record-meta">${formatLongDate(meal.mealAt)} · ${meal.inputMethod === "photo" ? "照片估算後確認" : "手動輸入"} · ${meal.items?.[0]?.portionText ? esc(meal.items[0].portionText) : ""}</div></div><div style="display:flex;align-items:center;gap:7px"><span class="meal-record-cal">${meal.totals?.caloriesKcal ?? mealTotals(meal).caloriesKcal} kcal</span><button class="icon-button" data-action="delete-meal" data-id="${meal.id}" type="button" aria-label="刪除餐點">${icon("trash")}</button></div></div>`).join("")}</div>` : emptyState("尚無餐點紀錄", "手動輸入或使用照片模擬辨識，儲存前請先確認內容。", "meal", "manual-meal", "手動新增");
  return `<div class="page-head"><div><div class="eyebrow">AWARE EATING</div><h1>餐點分析</h1><p class="page-subtitle">透過照片取得營養估算，再由你確認、修正並儲存。</p></div><div class="head-actions">${button("手動輸入", "manual-meal", { className: "btn-primary", icon: "plus" })}</div></div><div class="meal-grid"><div class="home-main">${uploadCard}<section class="card card-pad"><div class="section-title"><div><h2>最近餐點</h2><p>只保留確認後的營養資料，不保留原圖。</p></div><span class="tag gray">${meals.length} 筆</span></div>${savedMeals}</section></div><aside class="home-aside"><section class="card card-pad"><div class="section-title"><div><h2>本週飲食紀錄</h2><p>${formatWeekRange(week)}</p></div><span class="tag orange">估算值</span></div><div class="stat-tiles"><div class="stat-tile"><div class="stat-label">記錄餐點</div><div class="stat-number">${weeklyMeals.length}<small>餐</small></div></div><div class="stat-tile"><div class="stat-label">估算總熱量</div><div class="stat-number">${formatNumber(totalKcal)}<small>kcal</small></div></div><div class="stat-tile"><div class="stat-label">平均每餐</div><div class="stat-number">${weeklyMeals.length ? formatNumber(Math.round(totalKcal / weeklyMeals.length)) : "—"}<small>${weeklyMeals.length ? "kcal" : ""}</small></div></div></div></section><div class="disclaimer">${icon("info")}<span>熱量與營養素為 AI 模擬估算，不作為醫療或治療建議。照片確認或離開流程後即清除。</span></div></aside></div>`;
}

function renderReports(state) {
  const week = getWeekView(reportWeekOffset);
  const stats = summarizeWeek(state, week);
  const report = state.weeklyReports[week.key];
  const target = Number(state.profile.weeklyTargetSessions || 4);
  const bars = stats.days.map((day, index) => {
    const max = Math.max(45, ...stats.days.map((entry) => entry.minutes));
    const height = day.minutes ? Math.max(9, Math.round((day.minutes / max) * 100)) : 4;
    return `<div class="report-bar-col"><div class="report-bar-track"><div class="report-bar" style="height:${height}px" title="${day.minutes} 分鐘"></div></div><span>${WEEKDAY_NAMES[index].replace("週", "")}</span></div>`;
  }).join("");
  const generated = aiBusy ? `<div class="grid grid-2" style="margin-top:18px"><section class="card card-pad"><div class="section-title"><div><h2>運動趨勢</h2><p>依訓練紀錄統計</p></div></div><div class="report-bars">${bars}</div></section><section class="card card-pad"><div class="section-title"><div><h2>正在整理本週回顧</h2><span class="tag blue">模擬 AI</span></div></div><div class="loading-skeleton" style="height:125px;margin:14px 0"></div><p class="tiny">正在整理運動、目標與可用心率摘要。餐點資料不會納入。</p></section></div>` : report ? `<div class="grid grid-2" style="margin-top:18px"><section class="card card-pad"><div class="section-title"><div><h2>運動趨勢</h2><p>依訓練紀錄統計</p></div><span class="tag">${stats.activityCount} 次</span></div><div class="report-bars">${bars}</div><div class="tiny" style="margin-top:10px">每日運動分鐘數 · ${formatWeekRange(week)}</div></section><section class="card card-pad"><div class="section-title"><div><h2>每週回顧</h2><p>生成於 ${formatDate(report.generatedAt, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p></div><span class="tag blue">模擬 AI</span></div><p style="margin:0;color:var(--ink-2);font-size:13px;line-height:1.8">${esc(report.summary)}</p><div class="recommendation" style="margin-top:17px"><span class="recommendation-icon">${icon("spark")}</span><h3>給下週的一個建議</h3><p>${esc(report.recommendation)}</p></div></section></div>` : `<div class="grid grid-2" style="margin-top:18px"><section class="card card-pad"><div class="section-title"><div><h2>運動趨勢</h2><p>依訓練紀錄統計</p></div></div><div class="report-bars">${bars}</div><div class="tiny" style="margin-top:10px">每日運動分鐘數 · ${formatWeekRange(week)}</div></section><section class="card card-pad"><div class="empty-state"><div><span class="empty-state-icon">${icon("spark")}</span><h3>建立本週運動回顧</h3><p>回顧只會分析運動次數、時間、目標與可用心率，不包含餐點資料。</p>${button("產生本週回顧", "generate-report", { className: "btn-primary btn-small", icon: "spark" })}</div></div></section></div>`;
  return `<div class="page-head"><div><div class="eyebrow">REFLECT & RESET</div><h1>每週回顧</h1><p class="page-subtitle">讓一週的紀錄成為下週的參考，不會自動變更你的計畫。</p></div><div class="head-actions">${report ? button(aiBusy ? "正在產生" : "重新產生", "generate-report", { className: "btn-primary", icon: "spark", attrs: aiBusy ? "disabled" : "" }) : ""}</div></div><section class="report-hero"><div class="eyebrow">WEEKLY MOVEMENT REVIEW</div><h2>${formatWeekRange(week)}</h2><p>用幾個清楚的數字看見累積。AI 建議僅供一般運動參考，不作為醫療判斷。</p><div class="report-stats"><div class="report-stat"><span>運動次數</span><strong>${stats.activityCount}<small style="font-size:11px;font-weight:500"> 次</small></strong></div><div class="report-stat"><span>運動時間</span><strong>${stats.totalMinutes}<small style="font-size:11px;font-weight:500"> 分鐘</small></strong></div><div class="report-stat"><span>本週目標</span><strong>${target}<small style="font-size:11px;font-weight:500"> 次</small></strong></div><div class="report-stat"><span>平均心率</span><strong>${stats.avgHeartRateBpm ?? "—"}<small style="font-size:11px;font-weight:500"> ${stats.avgHeartRateBpm ? "bpm" : ""}</small></strong></div></div></section><div class="section-title" style="margin-top:20px"><div class="week-toolbar"><button class="icon-button" type="button" data-action="report-week-prev" aria-label="前一週">${icon("left")}</button><div class="week-label">${reportWeekOffset === 0 ? "本週紀錄" : formatWeekRange(week)}</div><button class="icon-button" type="button" data-action="report-week-next" aria-label="下一週" ${reportWeekOffset >= 0 ? "disabled" : ""}>${icon("right")}</button>${reportWeekOffset !== 0 ? button("回到本週", "report-week-today", { className: "btn-small" }) : ""}</div><span class="tag gray">${report ? "已儲存回顧" : "尚未產生回顧"}</span></div>${generated}<div class="disclaimer" style="margin-top:17px">${icon("info")}<span>回顧僅分析運動紀錄、目標與心率摘要；餐點資料不會送入本週運動回顧，也不會自動建立或修改計畫。</span></div>`;
}

function renderSettings(state) {
  const profile = state.profile;
  const consent = Boolean(profile.aiConsentAt);
  const goalOptions = Object.entries(GOALS).map(([key, item]) => `<option value="${key}" ${profile.primaryGoal === key ? "selected" : ""}>${esc(item.label)}</option>`).join("");
  return `<div class="page-head"><div><div class="eyebrow">YOUR ACCOUNT</div><h1>帳號與設定</h1><p class="page-subtitle">管理個人目標、AI 使用同意與你的瀏覽器內資料。</p></div></div><div class="settings-grid"><nav class="card settings-nav" aria-label="設定分類"><button class="active" type="button" data-action="settings-scroll" data-target="profile-settings">${icon("settings")}個人資料</button><button type="button" data-action="settings-scroll" data-target="privacy-settings">${icon("shield")}AI 與隱私</button><button type="button" data-action="settings-scroll" data-target="data-settings">${icon("download")}資料管理</button></nav><div class="home-main"><section class="card card-pad settings-section" id="profile-settings"><div class="section-title"><div><h2>個人資料與目標</h2><p>這些資料只存在目前瀏覽器的模擬儲存空間。</p></div><span class="avatar">${esc(initials(profile.displayName))}</span></div><form id="profile-form"><div class="form-grid"><div class="field"><label for="profile-name">顯示名稱</label><input class="input" id="profile-name" name="displayName" maxlength="40" required value="${esc(profile.displayName)}"></div><div class="field"><label for="profile-email">Google 帳號</label><input class="input" id="profile-email" value="${esc(profile.email)}" readonly aria-readonly="true"><span class="field-hint">原型使用模擬帳號，不會連接 Google。</span></div><div class="field"><label for="profile-goal">主要目標</label><select class="select" id="profile-goal" name="primaryGoal">${goalOptions}</select></div><div class="field"><label for="profile-target">每週運動目標</label><select class="select" id="profile-target" name="weeklyTargetSessions">${[1,2,3,4,5,6,7].map((n) => `<option value="${n}" ${Number(profile.weeklyTargetSessions) === n ? "selected" : ""}>每週 ${n} 次</option>`).join("")}</select></div><div class="field"><label>時區</label><input class="input" value="Asia/Taipei" readonly></div></div><div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn btn-primary" type="submit">儲存設定</button></div></form></section>
    <section class="card card-pad settings-section" id="privacy-settings"><div class="section-title"><div><h2>AI 與隱私</h2><p>實際使用 AI 前，系統會說明會傳送哪些資料及用途。</p></div><span class="tag ${consent ? "" : "gray"}">${consent ? "已同意" : "尚未同意"}</span></div><div class="setting-row"><div class="setting-copy"><strong>AI 使用同意</strong><span>${consent ? `同意時間：${formatLongDate(profile.aiConsentAt)}` : "未同意時仍可手動記錄運動與餐點。"}</span></div><div class="setting-actions">${consent ? button("撤回同意", "revoke-consent", { className: "btn-small" }) : button("查看說明", "show-consent", { className: "btn-small btn-soft" })}</div></div><div class="no-data-notice">${icon("info")}<span>目前所有 AI 功能均為本機模擬。餐點照片只在辨識流程中暫存，不會保存至帳戶資料；每週回顧不包含餐點資料。</span></div></section>
    <section class="card card-pad settings-section" id="data-settings"><div class="section-title"><div><h2>資料管理</h2><p>匯出、清除或結束目前的模擬帳戶。</p></div></div><div class="setting-row"><div class="setting-copy"><strong>匯出個人資料</strong><span>下載此瀏覽器中保存的計畫、訓練、餐點與回顧 JSON。</span></div><div class="setting-actions">${button("匯出資料", "export-data", { className: "btn-small", icon: "download" })}</div></div><div class="setting-row"><div class="setting-copy"><strong>登出</strong><span>保留本機資料，下次仍可使用模擬登入進入。</span></div><div class="setting-actions">${button("登出", "logout", { className: "btn-small" })}</div></div><div class="setting-row"><div class="setting-copy"><strong>刪除模擬帳戶資料</strong><span>清除此瀏覽器中的個人設定、計畫、紀錄與回顧。</span></div><div class="setting-actions">${button("刪除資料", "delete-account", { className: "btn-small btn-danger", icon: "trash" })}</div></div></section><div class="tiny text-right">前端展示版本 · 資料保存在此瀏覽器 localStorage，不會上傳至伺服器。</div></div></div>`;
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

function renderWorkoutModal(input = {}, state) {
  const workout = input.id ? state.workouts.find((item) => item.id === input.id) : null;
  const plan = input.planId ? state.plans.find((item) => item.id === input.planId) : null;
  const base = workout || {};
  const type = base.activityType || plan?.activityType || input.activityType || "strength";
  const parts = workout ? currentTimeParts(new Date(workout.performedAt)) : currentTimeParts(new Date());
  const initialExercises = base.exercises?.length ? base.exercises : [{ name: "", sets: [{ setNo: 1, reps: "", weightKg: "" }] }];
  const exerciseRows = initialExercises.map((exercise) => `<div class="exercise-row"><input class="input" name="exerciseName" aria-label="動作名稱" placeholder="深蹲" value="${esc(exercise.name)}"><input class="input" name="exerciseSets" aria-label="組數" type="number" min="1" max="20" value="${exercise.sets?.length || 3}"><input class="input" name="exerciseReps" aria-label="次數" type="number" min="1" max="200" value="${exercise.sets?.[0]?.reps ?? ""}"><input class="input" name="exerciseWeight" aria-label="重量公斤" type="number" min="0" step="0.5" value="${exercise.sets?.[0]?.weightKg ?? ""}"><button class="icon-button" type="button" data-action="remove-exercise" aria-label="移除動作">${icon("close")}</button></div>`).join("");
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal wide" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">${workout ? "編輯訓練紀錄" : "新增運動紀錄"}</h2><p>重量、時間、次數不得為負值；心率為選填。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><form id="workout-form"><div class="modal-body"><input type="hidden" name="id" value="${workout?.id ?? ""}"><input type="hidden" name="planId" value="${workout?.planId ?? plan?.id ?? ""}"><div class="form-grid"><div class="field"><label for="workout-type">活動類型</label><select class="select" id="workout-type" name="activityType"><option value="strength" ${type === "strength" ? "selected" : ""}>重訓</option><option value="cardio" ${type === "cardio" ? "selected" : ""}>有氧</option></select></div><div class="field"><label for="workout-title">訓練名稱</label><input class="input" id="workout-title" name="title" required maxlength="60" value="${esc(base.title || plan?.title || "")}" placeholder="例如：全身肌力訓練"></div><div class="field"><label for="workout-date">日期</label><input class="input" id="workout-date" name="date" type="date" required value="${parts.date}"></div><div class="field"><label for="workout-time">開始時間</label><input class="input" id="workout-time" name="time" type="time" required value="${parts.time}"></div><div class="field"><label for="workout-duration">運動時間（分鐘）</label><input class="input" id="workout-duration" name="durationMin" type="number" min="1" max="1440" required value="${base.durationMin ?? plan?.plannedDurationMin ?? ""}"></div><div class="field cardio-field ${type !== "cardio" ? "hidden" : ""}"><label for="workout-distance">距離（km，選填）</label><input class="input" id="workout-distance" name="distanceKm" type="number" min="0" step="0.1" value="${base.distanceKm ?? ""}"></div><div class="field"><label for="workout-heart">平均心率（bpm，選填）</label><input class="input" id="workout-heart" name="avgHeartRateBpm" type="number" min="30" max="240" value="${base.avgHeartRateBpm ?? ""}"></div><div class="field full strength-field ${type !== "strength" ? "hidden" : ""}"><label>訓練動作</label><div class="exercise-head"><span>動作名稱</span><span>組數</span><span>次數</span><span>重量 kg</span><span></span></div><div class="exercise-list" id="exercise-list">${exerciseRows}</div><button class="btn btn-small" style="margin-top:9px" data-action="add-exercise" type="button">${icon("plus")}新增動作</button></div><div class="field full"><label for="workout-notes">備註（選填）</label><textarea class="textarea" id="workout-notes" name="notes" maxlength="500" placeholder="記下今天的狀態、感受或調整">${esc(base.notes || "")}</textarea></div></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">儲存訓練</button></footer></form></section></div>`;
}

function renderMealUploadModal(payload = {}) {
  const preview = pendingMealUrl ? `<div class="meal-preview"><div class="preview-image-wrap"><img class="preview-image" src="${pendingMealUrl}" alt="待辨識餐點照片"><button class="preview-remove" type="button" data-action="remove-pending-photo" aria-label="移除照片">${icon("close")}</button></div><div><span class="tag orange">本機暫存</span><h3 style="margin:11px 0 5px;font-size:14px">${esc(pendingMealFile?.name ?? "餐點照片")}</h3><p class="tiny">照片只會在這個頁面暫存供模擬辨識。儲存餐點時不會保存原圖。</p>${payload.error ? `<div class="form-error show" style="margin:9px 0">${esc(payload.error)}</div>` : ""}${aiBusy ? `<div class="loading-skeleton" style="min-height:38px;margin-top:13px"></div><p class="tiny">正在模擬分析餐點…</p>` : `<button class="btn btn-primary btn-small" type="button" data-action="analyze-meal">${icon("spark")}模擬辨識餐點</button>`}</div></div>` : `<div class="upload-zone"><div><span class="upload-zone-icon">${icon("upload")}</span><h3>選擇餐點照片</h3><p>JPG、PNG、WebP，檔案上限 8 MB。照片不會上傳或留存。</p><input class="hidden" id="modal-meal-file" type="file" accept="image/png,image/jpeg,image/webp"><button class="btn btn-primary btn-small" type="button" data-action="choose-modal-photo">${icon("upload")}選擇照片</button></div></div>`;
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">照片餐點估算</h2><p>先確認估算結果，再決定是否保存。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><div class="modal-body">${preview}<div class="disclaimer" style="margin-top:15px">${icon("info")}<span>AI 估算可能有誤差。使用前需同意將餐點照片送至 AI 服務進行分析。</span></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="manual-from-photo">手動輸入</button><button class="btn" type="button" data-action="close-modal">取消</button></footer></section></div>`;
}

function renderMealEditModal(input = {}) {
  const item = input.item || {};
  const parts = currentTimeParts(input.mealAt ? new Date(input.mealAt) : new Date());
  const imageMarkup = pendingMealUrl ? `<img class="meal-edit-preview" src="${pendingMealUrl}" alt="暫存中的餐點照片">` : `<div class="meal-edit-preview" style="display:grid;place-items:center;color:var(--green-700)">${icon("meal")}</div>`;
  const fields = [["name", "食物名稱", item.name || "餐點", "text"], ["portionText", "份量描述", item.portionText || "約 1 份", "text"], ["caloriesKcal", "熱量 kcal", item.caloriesKcal ?? 620, "number"], ["proteinG", "蛋白質 g", item.proteinG ?? 34, "number"], ["carbsG", "碳水 g", item.carbsG ?? 68, "number"], ["fatG", "脂肪 g", item.fatG ?? 22, "number"]];
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal wide" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">確認餐點資料</h2><p>請核對食物與份量，營養素可以修改。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><form id="meal-form"><div class="modal-body"><div class="meal-edit-layout">${imageMarkup}<div class="meal-edit-fields">${fields.map(([name, label, value, type]) => `<div class="field"><label for="meal-${name}">${label}</label><input class="input" id="meal-${name}" name="${name}" type="${type}" ${type === "number" ? "min=0 step=1 required" : "required maxlength=80"} value="${esc(value)}"></div>`).join("")}<div class="field"><label for="meal-date">用餐日期</label><input class="input" id="meal-date" name="date" type="date" required value="${parts.date}"></div><div class="field"><label for="meal-time">用餐時間</label><input class="input" id="meal-time" name="time" type="time" required value="${parts.time}"></div></div></div><div class="disclaimer" style="margin-top:14px">${icon("info")}<span>${input.estimated ? "數值為模擬 AI 估算，保存前請確認。" : "儲存後僅保留你確認的營養資料，不保存原始照片。"}</span></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">確認並儲存</button></footer></form></section></div>`;
}

function renderConsentModal(payload = {}) {
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">AI 資料使用說明</h2><p>使用 AI 功能前，請先了解資料處理方式。</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><div class="modal-body"><p style="color:var(--ink-2);font-size:12px">同意後，你選擇使用的 AI 功能會將相關資料送至第三方模型服務進行分析：</p><div class="consent-options"><div class="consent-option">${icon("activity")}<span><strong>每週運動回顧</strong><br>運動次數、時間、目標及可用心率摘要。不會包含餐點資料。</span></div><div class="consent-option">${icon("meal")}<span><strong>餐點照片估算</strong><br>你選擇的餐點照片會用於分析；照片確認或離開流程後即清除，不會保存原圖。</span></div></div><div class="no-data-notice" style="margin-top:14px">${icon("info")}<span>目前此原型只執行本機模擬，不會連接第三方 AI。你仍可在未同意時手動輸入資料。</span></div></div><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">稍後再說</button><button class="btn btn-primary" type="button" data-action="accept-consent" data-next="${esc(payload.next || "")}">我已了解並同意</button></footer></section></div>`;
}

function renderConfirmModal(payload = {}) {
  const destructive = payload.kind === "delete-account";
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="alertdialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><div><h2 id="modal-title">${esc(payload.title || (destructive ? "刪除所有資料？" : "確認刪除？"))}</h2><p>${esc(payload.message || (destructive ? "這會清除目前瀏覽器保存的個人資料、計畫、訓練、餐點與回顧，且無法復原。" : "刪除後無法復原此筆資料。"))}</p></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></header><footer class="modal-foot"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn btn-danger" type="button" data-action="confirm-delete">${icon("trash")}${destructive ? "確認刪除資料" : "刪除"}</button></footer></section></div>`;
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
    const result = await mockAI.analyzeMealPhoto(pendingMealFile);
    aiBusy = false;
    modalState = { type: "meal-edit", payload: { item: result, estimated: true, mealAt: new Date().toISOString() } };
    render();
  } catch (error) {
    aiBusy = false;
    modalState = { type: "meal-upload", payload: { error: error instanceof MockAIError ? error.message : "分析失敗，請重試或改用手動輸入。" } };
    render();
  }
}

async function generateReport() {
  const state = repository.getState();
  if (!state.profile.aiConsentAt) {
    modalState = { type: "consent", payload: { next: "report" } };
    render();
    return;
  }
  const week = getWeekView(reportWeekOffset);
  const summary = summarizeWeek(state, week);
  aiBusy = true;
  render();
  try {
    const review = await mockAI.generateWeeklyReview(summary, GOALS[state.profile.primaryGoal]?.label);
    repository.saveWeeklyReport(week.key, { ...review, weekStart: week.start.toISOString(), weekEnd: week.end.toISOString(), activityCount: summary.activityCount, totalMinutes: summary.totalMinutes, avgHeartRateBpm: summary.avgHeartRateBpm });
    showToast("本週回顧已產生", "AI 模擬建議已保存，計畫不會自動變更。", "success");
  } catch (error) {
    showToast("回顧產生失敗", "請稍後重試；現有紀錄不會受到影響。", "error");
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
  if (!repository.isAuthenticated()) root.innerHTML = renderLogin();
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
    form.querySelector(".modal-body")?.prepend(error);
  }
  error.textContent = message;
  error.classList.add("show");
}

function setExerciseTypeVisibility(type) {
  document.querySelectorAll(".strength-field").forEach((element) => element.classList.toggle("hidden", type !== "strength"));
  document.querySelectorAll(".cardio-field").forEach((element) => element.classList.toggle("hidden", type !== "cardio"));
}

function handlePlanSubmit(form) {
  const data = collectForm(form);
  if (!data.title.trim()) return formError(form, "請輸入計畫名稱。");
  const duration = Number(data.plannedDurationMin || 0);
  if (duration < 0 || duration > 300) return formError(form, "預計時間需介於 0 到 300 分鐘。");
  const existing = data.id ? repository.getState().plans.find((item) => item.id === data.id) : null;
  repository.savePlan({
    ...(existing || {}), id: data.id || undefined, title: data.title.trim(), activityType: data.activityType,
    scheduledAt: mergeDateAndTime(data.date, data.time), timeZone: "Asia/Taipei",
    plannedDurationMin: duration || null, reminderEnabled: document.querySelector("#plan-reminder")?.getAttribute("aria-checked") === "true",
    status: existing?.status || "planned", completedWorkoutId: existing?.completedWorkoutId || null,
  });
  closeModal();
  showToast(existing ? "計畫已更新" : "計畫已建立", "你可以在每週計畫中查看安排。", "success");
}

function handleWorkoutSubmit(form) {
  const data = collectForm(form);
  const duration = Number(data.durationMin);
  const heart = data.avgHeartRateBpm === "" ? null : Number(data.avgHeartRateBpm);
  const distance = data.distanceKm === "" ? null : Number(data.distanceKm);
  if (!data.title.trim()) return formError(form, "請輸入訓練名稱。");
  if (!Number.isFinite(duration) || duration < 1 || duration > 1440) return formError(form, "運動時間需介於 1 到 1440 分鐘。");
  if (heart != null && (!Number.isFinite(heart) || heart < 30 || heart > 240)) return formError(form, "心率請輸入 30 至 240 bpm，或留空。");
  if (distance != null && (!Number.isFinite(distance) || distance < 0)) return formError(form, "距離不得為負值。");
  const names = [...form.querySelectorAll('[name="exerciseName"]')];
  const setsInputs = [...form.querySelectorAll('[name="exerciseSets"]')];
  const repsInputs = [...form.querySelectorAll('[name="exerciseReps"]')];
  const weightInputs = [...form.querySelectorAll('[name="exerciseWeight"]')];
  const exercises = [];
  if (data.activityType === "strength") {
    for (let index = 0; index < names.length; index += 1) {
      const name = names[index].value.trim();
      if (!name) continue;
      const setCount = Number(setsInputs[index].value);
      const reps = Number(repsInputs[index].value);
      const weight = Number(weightInputs[index].value);
      if (!Number.isInteger(setCount) || setCount < 1 || setCount > 20 || !Number.isInteger(reps) || reps < 1 || !Number.isFinite(weight) || weight < 0) return formError(form, "動作的組數、次數需大於 0，重量不得為負數。");
      exercises.push({ name, sets: Array.from({ length: setCount }, (_, setIndex) => ({ setNo: setIndex + 1, reps, weightKg: weight })) });
    }
  }
  if (data.activityType === "strength" && !exercises.length) return formError(form, "請至少填寫一個訓練動作；若要記錄跑步或騎乘，請選擇有氧。");
  const existing = data.id ? repository.getState().workouts.find((item) => item.id === data.id) : null;
  repository.saveWorkout({
    ...(existing || {}), id: data.id || undefined, planId: data.planId || null, activityType: data.activityType,
    title: data.title.trim(), performedAt: mergeDateAndTime(data.date, data.time), durationMin: duration,
    distanceKm: data.activityType === "cardio" ? distance : null, avgHeartRateBpm: heart,
    notes: data.notes.trim() || null, exercises,
  });
  closeModal();
  showToast(existing ? "訓練紀錄已更新" : "運動已記錄", "歷史紀錄與本週摘要已更新。", "success");
}

function handleMealSubmit(form) {
  const data = collectForm(form);
  const numericFields = ["caloriesKcal", "proteinG", "carbsG", "fatG"];
  for (const field of numericFields) {
    if (!Number.isFinite(Number(data[field])) || Number(data[field]) < 0) return formError(form, "熱量與營養素不得為負值。");
  }
  const mealAt = mergeDateAndTime(data.date, data.time);
  const totals = { caloriesKcal: Number(data.caloriesKcal), proteinG: Number(data.proteinG), carbsG: Number(data.carbsG), fatG: Number(data.fatG) };
  repository.saveMeal({ mealAt, items: [{ name: data.name.trim(), portionText: data.portionText.trim(), ...totals }], totals, inputMethod: modalState?.payload?.estimated ? "photo" : "manual" });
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
  showToast("資料匯出完成", "JSON 檔案已下載至你的裝置。", "success");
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
  if (action === "backdrop-close") {
    if (event.target === actionButton) closeModal();
    return;
  }
  if (action === "login") {
    repository.signIn();
    render();
    if (repository.getState().profile.setupComplete) checkReminders();
    return;
  }
  if (action === "new-plan") { modalState = { type: "plan", payload: {} }; render(); return; }
  if (action === "edit-plan") { modalState = { type: "plan", payload: { id } }; render(); return; }
  if (action === "complete-plan") {
    const plan = repository.getState().plans.find((item) => item.id === id);
    if (plan) { modalState = { type: "workout", payload: { planId: plan.id, activityType: plan.activityType } }; render(); }
    return;
  }
  if (action === "delete-plan") { modalState = { type: "confirm", payload: { kind: "plan", id, title: "刪除這項計畫？", message: "刪除後無法復原此項運動計畫。" } }; render(); return; }
  if (action === "plans-week-prev") { plansWeekOffset -= 1; render(); return; }
  if (action === "plans-week-next") { plansWeekOffset += 1; render(); return; }
  if (action === "plans-week-today") { plansWeekOffset = 0; render(); return; }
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
  if (action === "report-week-prev") { reportWeekOffset -= 1; render(); return; }
  if (action === "report-week-next") { reportWeekOffset = Math.min(0, reportWeekOffset + 1); render(); return; }
  if (action === "report-week-today") { reportWeekOffset = 0; render(); return; }
  if (action === "close-modal") { closeModal(); return; }
  if (action === "accept-consent") {
    repository.updateProfile({ aiConsentAt: new Date().toISOString() });
    const next = actionButton.dataset.next;
    if (next === "meal") modalState = { type: "meal-upload", payload: {} };
    else { modalState = null; render(); if (next === "report") { await generateReport(); return; } }
    render();
    if (next === "meal") await analyzePendingMeal();
    return;
  }
  if (action === "show-consent") { modalState = { type: "consent", payload: {} }; render(); return; }
  if (action === "revoke-consent") {
    modalState = { type: "confirm", payload: { kind: "revoke-consent", title: "撤回 AI 使用同意？", message: "撤回後，需再次同意才能使用模擬 AI 功能；手動輸入仍可使用。" } };
    render(); return;
  }
  if (action === "confirm-delete") {
    const payload = modalState?.payload || {};
    if (payload.kind === "plan") repository.deletePlan(payload.id);
    else if (payload.kind === "workout") repository.deleteWorkout(payload.id);
    else if (payload.kind === "meal") repository.deleteMeal(payload.id);
    else if (payload.kind === "revoke-consent") repository.updateProfile({ aiConsentAt: null });
    else if (payload.kind === "delete-account") { repository.deleteAllData(); currentPage = "home"; if (window.location.hash !== "#home") window.location.hash = "home"; modalState = null; render(); showToast("模擬帳戶資料已清除", "瀏覽器中的模擬資料已移除。", "success"); return; }
    modalState = null; render(); showToast(payload.kind === "revoke-consent" ? "已撤回 AI 使用同意" : "資料已刪除", payload.kind === "revoke-consent" ? "你仍可手動輸入訓練與餐點資料。" : "清單與摘要已更新。", "success"); return;
  }
  if (action === "export-data") { downloadData(); return; }
  if (action === "logout") { repository.signOut(); currentPage = "home"; if (window.location.hash !== "#home") window.location.hash = "home"; render(); showToast("已登出", "資料仍保留在此瀏覽器。", "info"); return; }
  if (action === "delete-account") { modalState = { type: "confirm", payload: { kind: "delete-account" } }; render(); return; }
  if (action === "settings-scroll") { document.getElementById(actionButton.dataset.target)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (action === "add-exercise") {
    const list = document.querySelector("#exercise-list");
    if (list) list.insertAdjacentHTML("beforeend", `<div class="exercise-row"><input class="input" name="exerciseName" aria-label="動作名稱" placeholder="例如：划船"><input class="input" name="exerciseSets" aria-label="組數" type="number" min="1" max="20" value="3"><input class="input" name="exerciseReps" aria-label="次數" type="number" min="1" max="200" placeholder="10"><input class="input" name="exerciseWeight" aria-label="重量公斤" type="number" min="0" step="0.5" placeholder="0"><button class="icon-button" type="button" data-action="remove-exercise" aria-label="移除動作">${icon("close")}</button></div>`);
    return;
  }
  if (action === "remove-exercise") { actionButton.closest(".exercise-row")?.remove(); return; }
});

root.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const formId = form.getAttribute("id");
  if (formId === "setup-form") {
    const values = collectForm(form);
    if (!values.primaryGoal || !values.weeklyTargetSessions) return;
    repository.completeSetup(values);
    currentPage = "home";
    if (window.location.hash !== "#home") window.location.hash = "home";
    render();
    showToast("目標已設定", "你可以隨時在帳號與設定中調整。", "success");
    checkReminders();
  } else if (formId === "plan-form") handlePlanSubmit(form);
  else if (formId === "workout-form") handleWorkoutSubmit(form);
  else if (formId === "meal-form") handleMealSubmit(form);
  else if (formId === "profile-form") {
    const values = collectForm(form);
    if (!values.displayName.trim()) return formError(form, "顯示名稱不可空白。");
    repository.updateProfile({ displayName: values.displayName.trim(), primaryGoal: values.primaryGoal, weeklyTargetSessions: Number(values.weeklyTargetSessions) });
    render();
    showToast("個人設定已儲存", "首頁目標與摘要將依新設定更新。", "success");
  }
});

root.addEventListener("change", (event) => {
  if (event.target.matches("#workout-type")) setExerciseTypeVisibility(event.target.value);
  if (event.target.matches("#meal-file, #modal-meal-file")) setPendingFile(event.target.files?.[0]);
});

root.addEventListener("input", (event) => {
  if (event.target.matches("#record-search")) {
    recordQuery = event.target.value;
    const grid = document.querySelector("#records-grid");
    if (grid) grid.innerHTML = renderRecordCards(repository.getState().workouts.slice().sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt)));
  }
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
