document.addEventListener("DOMContentLoaded", () => {
  const STORAGE_KEY = "slowfit_records_v1";
  const THEME_KEY = "slowfit_theme_v1";
  let records = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");

  // =========================================
  // 0. 다크모드 / 라이트모드 초기화 및 토글
  // =========================================
  const themeToggleBtn = document.getElementById("theme-toggle-btn");
  const savedTheme = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  let currentTheme = savedTheme || (prefersDark ? "dark" : "light");

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggleBtn.textContent = theme === "dark" ? "☀️ 화이트" : "🌙 다크";
    localStorage.setItem(THEME_KEY, theme);
  }

  applyTheme(currentTheme);

  themeToggleBtn.addEventListener("click", () => {
    currentTheme = currentTheme === "dark" ? "light" : "dark";
    applyTheme(currentTheme);
  });

  // =========================================
  // 1. 날짜 및 기본 요소 설정
  // =========================================
  const now = new Date();
  const daysKor = ["일", "월", "화", "수", "목", "금", "토"];

  function toDateKey(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const todayKey = toDateKey(now);
  document.getElementById("today-badge").textContent = `오늘 ${now.getMonth() + 1}/${now.getDate()} (${daysKor[now.getDay()]})`;

  const yearSelect = document.getElementById("year-select");
  const monthSelect = document.getElementById("month-select");
  const weekSelect = document.getElementById("week-select");
  const weekRangeText = document.getElementById("week-range-text");
  const dayCardsGrid = document.getElementById("day-cards-grid");

  const weeklyAvgEl = document.getElementById("weekly-avg-score");
  const monthlyAvgEl = document.getElementById("monthly-avg-score");

  const selectedDateTitle = document.getElementById("selected-date-title");
  const liveScoreBadge = document.getElementById("live-score-badge");
  const liveScoreNum = document.getElementById("live-score-num");

  const mealButtons = document.querySelectorAll(".toggle-btn");
  const mealCountEl = document.getElementById("meal-count");

  const totalWorkoutMinEl = document.getElementById("total-workout-min");
  const workoutTypeSelect = document.getElementById("workout-type");
  const workoutNameInput = document.getElementById("workout-name");
  const workoutMinInput = document.getElementById("workout-min");
  const addWorkoutBtn = document.getElementById("add-workout-btn");
  const workoutListEl = document.getElementById("workout-list");

  const alcoholCheck = document.getElementById("alcohol-check");
  const saveBtn = document.getElementById("save-btn");

  let selectedDateKey = todayKey;
  let workoutItems = [];

  // =========================================
  // 2. 점수 계산 및 색상 판별 (0점 시작 / 최대 100점 / 4단계 구간)
  // =========================================
  function getScoreColorClass(score, hasData = true) {
    if (!hasData) return "score-empty";
    if (score >= 100) return "score-blue";   // 100점: 파란색
    if (score >= 70) return "score-green";   // 70~99점: 초록색
    if (score >= 40) return "score-yellow";  // 40~69점: 노란색
    return "score-red";                      // 0~39점: 붉은색
  }

  function calculateScore({ meals = [], workouts = [], alcohol = false }) {
    let mealScore = 0; // 0점부터 시작 (최대 50점)
    const hasBreakfast = meals.includes("아침");
    const hasLunch = meals.includes("점심");
    const hasDinner = meals.includes("저녁");

    if (hasBreakfast) mealScore += 15;
    if (hasLunch) mealScore += 15;
    if (hasDinner) mealScore += 15;
    if (hasBreakfast && hasLunch && hasDinner) mealScore += 5; // 정규 3끼 모두 충족 시 +5점(45 -> 50점)
    if (meals.includes("간식/야식")) mealScore -= 10;

    mealScore = Math.max(0, Math.min(50, mealScore));

    // 운동 점수 (최대 50점)
    const totalMin = workouts.reduce((sum, item) => sum + Math.max(0, Number(item.minutes) || 0), 0);
    const workoutScore = Math.max(0, Math.min(50, totalMin));

    // 총점 (식사 최대 50점 + 운동 최대 50점 = 최고 100점)
    let total = mealScore + workoutScore;
    if (alcohol) total -= 25;

    return Math.max(0, Math.min(100, total));
  }

  // =========================================
  // 3. 년/월/주 계산 및 월~일 카드 렌더링
  // =========================================
  function getWeeksOfMonth(year, month) {
    const weeks = [];
    const firstDayOfMonth = new Date(year, month - 1, 1);
    const lastDayOfMonth = new Date(year, month, 0);

    const firstWeekday = firstDayOfMonth.getDay();
    const diffToMonday = firstWeekday === 0 ? -6 : 1 - firstWeekday;
    let currentMonday = new Date(year, month - 1, 1 + diffToMonday);

    let weekNum = 1;
    while (currentMonday <= lastDayOfMonth) {
      const daysArr = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(currentMonday);
        d.setDate(currentMonday.getDate() + i);
        daysArr.push(d);
      }

      if (daysArr[6] >= firstDayOfMonth) {
        weeks.push({
          week: weekNum,
          days: daysArr
        });
        weekNum++;
      }
      currentMonday.setDate(currentMonday.getDate() + 7);
    }
    return weeks;
  }

  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  for (let y = currentYear - 1; y <= currentYear + 1; y++) {
    const opt = document.createElement("option");
    opt.value = y;
    opt.textContent = `${y}년`;
    yearSelect.appendChild(opt);
  }

  for (let m = 1; m <= 12; m++) {
    const opt = document.createElement("option");
    opt.value = m;
    opt.textContent = `${m}월`;
    monthSelect.appendChild(opt);
  }

  yearSelect.value = currentYear;
  monthSelect.value = currentMonth;

  function populateWeekSelect(preferredWeek = null) {
    const y = Number(yearSelect.value);
    const m = Number(monthSelect.value);
    const weeks = getWeeksOfMonth(y, m);

    weekSelect.innerHTML = "";
    weeks.forEach((w) => {
      const opt = document.createElement("option");
      opt.value = w.week;
      opt.textContent = `${w.week}주차`;
      weekSelect.appendChild(opt);
    });

    if (preferredWeek && preferredWeek <= weeks.length) {
      weekSelect.value = preferredWeek;
    } else {
      weekSelect.value = 1;
    }
  }

  function renderWeekAndAverages() {
    const y = Number(yearSelect.value);
    const m = Number(monthSelect.value);
    const wNum = Number(weekSelect.value);
    const weeks = getWeeksOfMonth(y, m);
    const currentWeekObj = weeks.find((w) => w.week === wNum) || weeks[0];

    const startD = currentWeekObj.days[0];
    const endD = currentWeekObj.days[6];
    weekRangeText.textContent = `${y}년 ${m}월 ${wNum}주차 (${startD.getMonth() + 1}/${startD.getDate()} 월 ~ ${endD.getMonth() + 1}/${endD.getDate()} 일)`;

    dayCardsGrid.innerHTML = "";
    let weekScoreSum = 0;
    let weekRecordedCount = 0;

    currentWeekObj.days.forEach((dateObj) => {
      const key = toDateKey(dateObj);
      const rec = records[key];
      const hasData = Boolean(rec);
      const score = hasData ? rec.score : 0;

      if (hasData) {
        weekScoreSum += score;
        weekRecordedCount++;
      }

      const dayIndex = dateObj.getDay();
      let weekendClass = "";
      if (dayIndex === 6) weekendClass = "is-sat";
      if (dayIndex === 0) weekendClass = "is-sun";

      const card = document.createElement("button");
      card.type = "button";
      card.className = `day-card ${weekendClass} ${getScoreColorClass(score, hasData)} ${key === selectedDateKey ? "selected" : ""}`;
      card.innerHTML = `
        <span class="day-name">${daysKor[dayIndex]}</span>
        <span class="day-num">${dateObj.getDate()}</span>
        <span class="day-score">${hasData ? score + "점" : "-"}</span>
      `;

      card.addEventListener("click", () => {
        selectedDateKey = key;
        loadFormForDate(key);
        renderWeekAndAverages();
      });

      dayCardsGrid.appendChild(card);
    });

    const weeklyAvg = weekRecordedCount > 0 ? Math.round(weekScoreSum / weekRecordedCount) : 0;
    weeklyAvgEl.textContent = `${weeklyAvg}점`;

    const monthPrefix = `${y}-${String(m).padStart(2, "0")}-`;
    let monthScoreSum = 0;
    let monthRecordedCount = 0;

    Object.keys(records).forEach((dateKey) => {
      if (dateKey.startsWith(monthPrefix)) {
        monthScoreSum += records[dateKey].score;
        monthRecordedCount++;
      }
    });

    const monthlyAvg = monthRecordedCount > 0 ? Math.round(monthScoreSum / monthRecordedCount) : 0;
    monthlyAvgEl.textContent = `${monthlyAvg}점`;
  }

  // =========================================
  // 4. 운동 목록 렌더링 및 추가/삭제
  // =========================================
  function getTotalWorkoutMinutes() {
    return workoutItems.reduce((sum, item) => sum + Math.max(0, Number(item.minutes) || 0), 0);
  }

  function renderWorkoutList() {
    workoutListEl.innerHTML = "";

    if (workoutItems.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "workout-empty";
      emptyLi.textContent = "등록된 운동이 없습니다. 유산소/무산소와 종목·시간을 입력해 추가해 보세요.";
      workoutListEl.appendChild(emptyLi);
      return;
    }

    workoutItems.forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = "workout-list-item";

      const tagClass = item.type === "무산소" ? "anaerobic-tag" : "cardio-tag";
      const displayName = item.name || `${item.type} 운동`;

      li.innerHTML = `
        <span class="workout-type ${tagClass}">${item.type}</span>
        <span class="workout-list-name">${displayName}</span>
        <span class="workout-list-min">${item.minutes}분</span>
        <button type="button" class="delete-workout-btn" aria-label="${displayName} 삭제">삭제</button>
      `;

      li.querySelector(".delete-workout-btn").addEventListener("click", () => {
        workoutItems.splice(idx, 1);
        renderWorkoutList();
        updateLivePreview();
      });

      workoutListEl.appendChild(li);
    });
  }

  function addWorkoutFromInputs() {
    const type = workoutTypeSelect.value === "무산소" ? "무산소" : "유산소";
    const name = workoutNameInput.value.trim();
    const minutes = Math.max(0, Number(workoutMinInput.value) || 0);

    if (!name && minutes <= 0) {
      workoutNameInput.focus();
      return;
    }

    workoutItems.push({ type, name, minutes });
    workoutNameInput.value = "";
    workoutMinInput.value = 0;
    renderWorkoutList();
    updateLivePreview();
  }

  addWorkoutBtn.addEventListener("click", addWorkoutFromInputs);

  workoutNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addWorkoutFromInputs();
    }
  });

  // =========================================
  // 5. 폼 로드 및 실시간 업데이트
  // =========================================
  function loadFormForDate(dateKey) {
    const [yy, mm, dd] = dateKey.split("-").map(Number);
    const dObj = new Date(yy, mm - 1, dd);
    selectedDateTitle.textContent = `${yy}년 ${mm}월 ${dd}일 (${daysKor[dObj.getDay()]})`;

    const rec = records[dateKey] || {
      meals: [],
      workouts: [],
      alcohol: false
    };

    mealButtons.forEach((btn) => {
      if (rec.meals.includes(btn.dataset.meal)) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });

    if (Array.isArray(rec.workouts)) {
      workoutItems = rec.workouts.map((w) => ({
        type: w.type === "무산소" ? "무산소" : "유산소",
        name: String(w.name || "").trim(),
        minutes: Math.max(0, Number(w.minutes) || 0)
      }));
    } else {
      const migrated = [];
      if (Number(rec.cardioMin) > 0 || rec.cardioName) {
        migrated.push({
          type: "유산소",
          name: String(rec.cardioName || "").trim(),
          minutes: Math.max(0, Number(rec.cardioMin) || 0)
        });
      }
      if (Number(rec.anaerobicMin) > 0 || rec.anaerobicName) {
        migrated.push({
          type: "무산소",
          name: String(rec.anaerobicName || "").trim(),
          minutes: Math.max(0, Number(rec.anaerobicMin) || 0)
        });
      }
      workoutItems = migrated;
    }

    workoutTypeSelect.value = "유산소";
    workoutNameInput.value = "";
    workoutMinInput.value = 0;
    renderWorkoutList();

    alcoholCheck.checked = Boolean(rec.alcohol);

    updateLivePreview();
  }

  function updateLivePreview() {
    const activeMeals = Array.from(mealButtons)
      .filter((btn) => btn.classList.contains("active"))
      .map((btn) => btn.dataset.meal);

    mealCountEl.textContent = activeMeals.length;

    const totalMin = getTotalWorkoutMinutes();
    totalWorkoutMinEl.textContent = totalMin;

    const score = calculateScore({
      meals: activeMeals,
      workouts: workoutItems,
      alcohol: alcoholCheck.checked
    });

    liveScoreNum.textContent = score;
    liveScoreBadge.className = `live-score-badge ${getScoreColorClass(score, true)}`;
  }

  mealButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      btn.classList.toggle("active");
      updateLivePreview();
    });
  });

  document.querySelectorAll(".quick-btn[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const add = Number(btn.dataset.add) || 0;
      workoutMinInput.value = Math.max(0, Number(workoutMinInput.value) || 0) + add;
    });
  });

  document.getElementById("reset-workout-btn").addEventListener("click", () => {
    workoutItems = [];
    workoutNameInput.value = "";
    workoutMinInput.value = 0;
    renderWorkoutList();
    updateLivePreview();
  });

  alcoholCheck.addEventListener("change", updateLivePreview);

  saveBtn.addEventListener("click", () => {
    const activeMeals = Array.from(mealButtons)
      .filter((btn) => btn.classList.contains("active"))
      .map((btn) => btn.dataset.meal);

    const alcohol = alcoholCheck.checked;
    const score = calculateScore({
      meals: activeMeals,
      workouts: workoutItems,
      alcohol
    });

    records[selectedDateKey] = {
      meals: activeMeals,
      workouts: workoutItems.map((w) => ({ ...w })),
      alcohol,
      score
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    renderWeekAndAverages();

    const originalText = saveBtn.textContent;
    saveBtn.textContent = "✅ 건강 기록이 저장되었어요!";
    setTimeout(() => {
      saveBtn.textContent = originalText;
    }, 1200);
  });

  yearSelect.addEventListener("change", () => {
    populateWeekSelect(1);
    const weeks = getWeeksOfMonth(Number(yearSelect.value), Number(monthSelect.value));
    selectedDateKey = toDateKey(weeks[0].days[0]);
    loadFormForDate(selectedDateKey);
    renderWeekAndAverages();
  });

  monthSelect.addEventListener("change", () => {
    populateWeekSelect(1);
    const weeks = getWeeksOfMonth(Number(yearSelect.value), Number(monthSelect.value));
    selectedDateKey = toDateKey(weeks[0].days[0]);
    loadFormForDate(selectedDateKey);
    renderWeekAndAverages();
  });

  weekSelect.addEventListener("change", () => {
    const weeks = getWeeksOfMonth(Number(yearSelect.value), Number(monthSelect.value));
    const targetWeek = weeks.find((w) => w.week === Number(weekSelect.value)) || weeks[0];
    selectedDateKey = toDateKey(targetWeek.days[0]);
    loadFormForDate(selectedDateKey);
    renderWeekAndAverages();
  });

  // 초기 실행
  const initWeeks = getWeeksOfMonth(currentYear, currentMonth);
  const foundWeek = initWeeks.find((w) => w.days.some((d) => toDateKey(d) === todayKey));
  populateWeekSelect(foundWeek ? foundWeek.week : 1);
  loadFormForDate(selectedDateKey);
  renderWeekAndAverages();
});