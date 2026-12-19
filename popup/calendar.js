import {
  WEEKDAY_FORMATTER,
  MONTH_YEAR_FORMATTER,
  FULL_DATE_FORMATTER,
  toDateKey
} from "./dates.js";

export function createCalendarController(state, elements, { onDaySelected }) {
  function syncCalendarSelection(scrollToToday = false) {
    let todayCard = null;
    for (const card of elements.calendarDays.children) {
      const isSelected = card.dataset.dateKey === state.selectedDayKey;
      card.classList.toggle("selected", isSelected);
      card.setAttribute("aria-pressed", String(isSelected));
      if (card.classList.contains("today")) {
        todayCard = card;
      }
    }

    if (scrollToToday && todayCard) {
      requestAnimationFrame(() => {
        const container = elements.calendarDays;
        const targetLeft =
          todayCard.offsetLeft - (container.clientWidth - todayCard.offsetWidth) / 2;
        container.scrollLeft = Math.max(0, targetLeft);
      });
    }
  }

  function selectDay(dateKey) {
    if (state.selectedDayKey === dateKey) return;
    state.selectedDayKey = dateKey;
    syncCalendarSelection(false);
    onDaySelected();
  }

  function renderCalendar(scrollToToday = true) {
    const now = new Date();
    const todayKey = toDateKey(now);
    const monthKey = `${state.calendarYear}-${state.calendarMonth}`;
    if (
      state.renderedCalendarMonthKey === monthKey &&
      state.renderedTodayKey === todayKey &&
      elements.calendarDays.children.length > 0
    ) {
      syncCalendarSelection(scrollToToday);
      return;
    }

    const isCurrentMonth =
      state.calendarYear === now.getFullYear() &&
      state.calendarMonth === now.getMonth();
    const todayDay = now.getDate();
    const monthDate = new Date(state.calendarYear, state.calendarMonth, 1);
    const daysInMonth = new Date(state.calendarYear, state.calendarMonth + 1, 0).getDate();

    state.renderedCalendarMonthKey = monthKey;
    state.renderedTodayKey = todayKey;
    elements.calendarMonthLabel.textContent = MONTH_YEAR_FORMATTER.format(monthDate);
    elements.calendarDays.innerHTML = "";

    const fragment = document.createDocumentFragment();
    let todayCard = null;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(state.calendarYear, state.calendarMonth, day);
      const dateKey = toDateKey(date);
      const weekday = WEEKDAY_FORMATTER.format(date).replace(".", "");
      const fullDateLabel = FULL_DATE_FORMATTER.format(date);

      const card = document.createElement("button");
      card.type = "button";
      card.className = "day-card";
      card.dataset.dateKey = dateKey;
      if (isCurrentMonth && day === todayDay) {
        card.classList.add("today");
        card.setAttribute("aria-current", "date");
        todayCard = card;
      }
      if (state.selectedDayKey === dateKey) {
        card.classList.add("selected");
      }
      card.setAttribute("aria-pressed", String(state.selectedDayKey === dateKey));
      card.setAttribute("aria-label", fullDateLabel);
      card.title = fullDateLabel;

      const titleEl = document.createElement("span");
      titleEl.className = "day-title";
      titleEl.textContent = `${weekday} ${day}`;

      card.appendChild(titleEl);
      fragment.appendChild(card);
    }

    elements.calendarDays.appendChild(fragment);

    if (scrollToToday && todayCard) {
      requestAnimationFrame(() => {
        const container = elements.calendarDays;
        const targetLeft =
          todayCard.offsetLeft - (container.clientWidth - todayCard.offsetWidth) / 2;
        container.scrollLeft = Math.max(0, targetLeft);
      });
    }
  }

  function changeMonth(delta) {
    const next = new Date(state.calendarYear, state.calendarMonth + delta, 1);
    state.calendarYear = next.getFullYear();
    state.calendarMonth = next.getMonth();
    renderCalendar(true);
  }

  function goToToday() {
    const now = new Date();
    state.calendarYear = now.getFullYear();
    state.calendarMonth = now.getMonth();
    state.selectedDayKey = toDateKey(now);
    state.renderedCalendarMonthKey = "";
    renderCalendar(true);
    onDaySelected();
  }

  return {
    syncCalendarSelection,
    selectDay,
    renderCalendar,
    changeMonth,
    goToToday
  };
}
