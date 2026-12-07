import { escape, focusSection, won } from './common.mjs';
import { balance, foodGroups, groupIds, streak } from './meal-data.mjs';
import { classifyPhoto, preparePhoto } from './photo-ai.mjs';
import { deletePhoto, putPhoto } from './photo-store.mjs';

const fresh = () => ({ name: '', groups: [], photo: '', suggestions: [], status: '' });
const date = (at) => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' }).format(at);
const chips = (groups) => `<div class="chips">${groups.map((id) => `<span class="chip">${foodGroups[id].name} +${foodGroups[id].points}</span>`).join('')}</div>`;

export function mealsView(app) {
  let editing = false;
  let draft = fresh();
  let photoAttempt = 0;
  let saving = false;

  function form() {
    return `<form class="panel flow" id="meal-form" data-form="meal" tabindex="-1">
      <div class="row-between"><h2 class="panel-title">식사 남기기</h2><button type="button" class="text-button" data-action="cancel-meal">닫기</button></div>
      <div class="field">
        <label for="meal-photo">식사 사진 (선택)</label>
        <input type="file" id="meal-photo" accept="image/jpeg,image/png,image/webp">
      </div>
      <p class="section-description">첫 분석 때 AI 모델을 내려받아요. 사진은 이 기기에서 분석합니다.</p>
      ${draft.photo ? `<div class="photo-preview"><img src="${draft.photo}" alt="선택한 식사 사진"><button type="button" class="text-button" data-action="clear-photo">사진 제거</button></div>` : ''}
      ${draft.status ? `<p class="callout" aria-live="polite">${escape(draft.status)}</p>` : ''}
      ${draft.suggestions.length ? `<div class="choices" aria-label="AI 메뉴 후보">
        ${draft.suggestions.map((suggestion, index) => `<button type="button" data-action="suggestion" data-id="${index}" class="choice"><span class="choice-text"><strong>${escape(suggestion.name)}</strong><small>AI 추정 · ${suggestion.confidence}%</small></span><span class="arrow" aria-hidden="true">›</span></button>`).join('')}
      </div>` : ''}
      <div class="field"><label for="meal-name">메뉴 이름</label>
        <input id="meal-name" name="name" maxlength="80" required placeholder="예: 닭고기 도시락과 샐러드" value="${escape(draft.name)}">
      </div>
      <fieldset class="group-field">
        <legend>포함된 식품군 확인</legend>
        <div class="chips">${groupIds.map((id) => `<label class="chip selectable"><input type="checkbox" name="group" value="${id}" ${draft.groups.includes(id) ? 'checked' : ''}> ${foodGroups[id].name}</label>`).join('')}</div>
      </fieldset>
      <button class="button" ${saving ? 'disabled' : ''}>${saving ? '저장 중…' : '식사 기록 저장'}</button>
    </form>`;
  }

  function mission() {
    const current = app.mission;
    const completed = current.percent >= 100;
    const rewarded = app.data.coupons.some(({ week }) => week === current.week);
    return `<aside class="panel feature"><h2 class="panel-title">이번 주 미션</h2>
      <p class="mission-name">${foodGroups[current.group].name} 포함한 식사 ${current.target}번 기록하기</p>
      <p class="section-description">최근 식사에서 자주 빠진 식품군을 골랐어요.</p>
      <div class="row-between mission-progress"><strong>${current.count} / ${current.target}회</strong><strong>${current.percent}%</strong></div>
      <progress value="${current.count}" max="${current.target}" aria-label="주간 미션 달성률"></progress>
      ${completed ? '<p class="callout">주간 미션 달성 배지를 받았어요.</p>' : rewarded ? '<p class="section-description">이번 주 달성 배지를 받았어요.</p>' : ''}
      <p class="section-description">달성 보상 · ${won(app.settings.couponAmount)} 쿠폰 · ${app.settings.couponDays}일 이내 사용</p>
    </aside>`;
  }

  function mealList() {
    return `<section aria-labelledby="records-title">
      <div class="row-between"><h2 id="records-title" class="section-title">최근 기록</h2><span class="chip">연속 ${streak(app.data.meals)}일</span></div>
      ${app.data.meals.length ? `<div class="choices">${app.data.meals.map((meal) => `<article class="panel meal-card">
        <div class="row-between"><h3>${escape(meal.name)}</h3><strong class="score">${balance(meal.groups)}<small> / 100점</small></strong></div>
        <p class="section-description">${date(meal.at)}${meal.estimated ? ' · 사진 기반 추정' : meal.orderId ? ' · 가상 주문' : ''}</p>
        ${chips(meal.groups)}
        <div class="actions">
          ${app.shareMeal ? `<button type="button" class="text-button" data-action="share-meal" data-id="${meal.id}">광장에 공유</button>` : ''}
          <button type="button" class="text-button" data-action="delete-meal" data-id="${meal.id}">기록 삭제</button>
        </div>
      </article>`).join('')}</div>` : '<p class="panel empty">사진이나 메뉴 이름으로 첫 식사를 남겨보세요.</p>'}
    </section>`;
  }

  function orderHistory() {
    if (!app.data.orders.length && !app.data.coupons.length) return '';
    const now = Date.now();
    return `<details class="panel flow"><summary>가상 주문 및 쿠폰</summary>
      <div class="choices">
        ${app.data.orders.map((order) => `<div class="row-between history-row"><div><strong>${escape(order.main.name)} + ${escape(order.side.name)}</strong><p class="section-description">${date(order.orderedAt)} · ${escape(order.store.name)} · ${won(order.price.payable)}</p></div><span class="chip">${order.receivedAt ? '수령 완료' : '수령 대기'}</span></div>`).join('')}
        ${app.data.coupons.map((coupon) => `<div class="row-between history-row"><div><strong>${won(coupon.amount)} 미션 쿠폰</strong><p class="section-description">${date(coupon.expiresAt)}까지</p></div><span class="chip">${coupon.redeemed ? '사용 완료' : coupon.expiresAt <= now ? '만료' : '사용 가능'}</span></div>`).join('')}
      </div></details>`;
  }

  function render() {
    return `<section class="section-heading">
      <div><h1>식사 기록</h1><p class="section-description">무엇을 먹었는지 남기고 이번 주 균형을 확인해요.</p></div>
      <button type="button" class="button" data-action="add-meal">+ 식사 기록</button>
    </section>
    ${editing ? form() : ''}
    <div class="order-layout">${mealList()}${mission()}</div>
    ${orderHistory()}`;
  }

  function snapshot() {
    const element = document.getElementById('meal-form');
    if (!element) return;
    const data = new FormData(element);
    draft.name = data.get('name');
    draft.groups = data.getAll('group');
  }

  async function change(event) {
    if (event.target.id !== 'meal-photo') return;
    const file = event.target.files[0];
    if (!file) return;
    const attempt = ++photoAttempt;
    snapshot();
    draft.status = '사진을 준비하고 있어요.';
    draft.photo = '';
    draft.suggestions = [];
    app.render();
    try {
      const image = await preparePhoto(file);
      if (attempt !== photoAttempt) return;
      snapshot();
      draft.photo = image;
      draft.status = 'AI가 사진을 분석하고 있어요. 처음에는 모델을 받는 데 시간이 걸려요.';
      app.render();
      const suggestions = await classifyPhoto(image);
      if (attempt !== photoAttempt) return;
      snapshot();
      draft.suggestions = suggestions;
      draft.status = '메뉴 후보를 골라 이름과 식품군을 확인해 주세요.';
    } catch (error) {
      if (attempt !== photoAttempt) return;
      snapshot();
      draft.status = draft.photo
        ? 'AI 분석을 완료하지 못했어요. 사진을 다시 선택하거나 메뉴 이름과 식품군을 직접 입력해 주세요.'
        : error.message;
    }
    if (app.tab === 'meals') app.render();
  }

  async function submit(event) {
    if (event.target.dataset.form !== 'meal') return;
    event.preventDefault();
    if (saving) return;
    snapshot();
    const name = draft.name.trim();
    if (!name) {
      app.notify('메뉴 이름을 입력해 주세요.');
      return;
    }
    saving = true;
    ++photoAttempt;
    const meal = { id: crypto.randomUUID(), name, groups: draft.groups, at: Date.now(), hasPhoto: Boolean(draft.photo), estimated: draft.fromAI === true };
    app.render();
    try {
      if (draft.photo) await putPhoto(meal.id, draft.photo);
      app.addMeal(meal);
      editing = false;
      draft = fresh();
      app.notify('식사를 기록했어요.');
    } catch {
      app.notify('기록을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
    } finally {
      saving = false;
      app.render();
    }
  }

  async function click(action, id) {
    switch (action) {
      case 'add-meal': editing = true; focusSection('meal-form'); break;
      case 'cancel-meal': editing = false; ++photoAttempt; draft = fresh(); break;
      case 'clear-photo': snapshot(); ++photoAttempt; Object.assign(draft, { photo: '', suggestions: [], status: '' }); break;
      case 'suggestion': {
        Object.assign(draft, draft.suggestions[Number(id)], { fromAI: true });
        focusSection('meal-name');
        break;
      }
      case 'share-meal': return app.shareMeal(id);
      case 'delete-meal': {
        const meal = app.data.meals.find((entry) => entry.id === id);
        const prompt = app.shareMeal ? '이 기기에서 식사 기록을 삭제할까요? 광장에 공유한 게시물은 광장에서 삭제할 수 있어요.' : '이 식사 기록을 삭제할까요?';
        if (!meal || !window.confirm(prompt)) return;
        app.removeMeal(meal.id);
        if (meal.hasPhoto) await deletePhoto(meal.id);
        app.notify('식사 기록을 삭제했어요.');
        break;
      }
      default: return;
    }
    app.render();
  }
  return { render, click, change, submit };
}
