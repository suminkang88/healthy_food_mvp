const dayMs = 86400000;
const seoulOffset = 9 * 60 * 60 * 1000;

export const foodGroups = {
  grain: { name: '곡류', points: 25 },
  protein: { name: '단백질', points: 30 },
  vegetable: { name: '채소', points: 30 },
  fruit: { name: '과일', points: 15 },
};

export const groupIds = Object.keys(foodGroups);

export function balance(groups) {
  return groupIds.reduce((total, id) => total + (groups.includes(id) ? foodGroups[id].points : 0), 0);
}

export function koreanDay(at) {
  return Math.floor((at + seoulOffset) / dayMs);
}

export function koreanWeek(at) {
  const day = koreanDay(at);
  const monday = day - ((day + 3) % 7 + 7) % 7;
  return new Date(monday * dayMs).toISOString().slice(0, 10);
}

export function createMission(meals, target, now) {
  const recent = meals.filter(({ at }) => at <= now && koreanDay(at) >= koreanDay(now) - 6);
  const candidates = ['vegetable', 'fruit', 'protein', 'grain'];
  const counts = candidates.map((id) => recent.filter(({ groups }) => groups.includes(id)).length);
  return { week: koreanWeek(now), group: candidates[counts.indexOf(Math.min(...counts))], target };
}

export function progressFor(meals, mission, now) {
  const count = meals.filter(({ at, groups }) => at <= now && koreanWeek(at) === mission.week
    && groups.includes(mission.group)).length;
  return Math.min(count, mission.target);
}

export function updateMissions(state, settings, now = Date.now()) {
  const week = koreanWeek(now);
  if (state.mission?.week !== week) state.mission = createMission(state.meals, settings.missionTarget, now);
  const count = progressFor(state.meals, state.mission, now);
  const rewarded = state.coupons.some((coupon) => coupon.week === week);
  if (count >= state.mission.target && !rewarded) {
    state.coupons.unshift({
      id: crypto.randomUUID(), week, amount: settings.couponAmount, expiresAt: now + settings.couponDays * dayMs,
      redeemed: false,
    });
  }
  return { ...state.mission, count, percent: Math.round(count / state.mission.target * 100) };
}

export function streak(meals, now = Date.now()) {
  const days = new Set(meals.filter(({ at }) => at <= now).map(({ at }) => koreanDay(at)));
  let day = koreanDay(now);
  if (!days.has(day)) day -= 1;
  let count = 0;
  while (days.has(day)) {
    count += 1;
    day -= 1;
  }
  return count;
}
