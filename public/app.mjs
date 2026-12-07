import { escape, focusSection, load, request, save } from './common.mjs';
import { orderView } from './order.mjs';
import { mealsView } from './meals.mjs';
import { updateMissions } from './meal-data.mjs';

const root = document.getElementById('app');
const toast = document.getElementById('toast');
const profileLabel = document.getElementById('profile-label');
const storage = load();
let toastTimer;
let profile = false;

const app = {
  data: storage,
  tab: 'order',
  save: () => save(storage),
  render,
  notify(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
  },
  logOrder(order) {
    if (!storage.meals.some(({ orderId }) => orderId === order.id)) {
      app.addMeal({
        id: crypto.randomUUID(), orderId: order.id, name: `${order.main.name} + ${order.side.name}`,
        groups: [...new Set([...order.main.groups, order.side.group])], at: Date.now(),
      });
    }
    location.hash = 'meals';
  },
  addMeal(meal) {
    storage.meals.unshift(meal);
    refreshMission();
    app.save();
  },
  removeMeal(id) {
    storage.meals = storage.meals.filter((entry) => entry.id !== id);
    refreshMission();
    app.save();
  },
};

const views = {
  order: orderView(app),
  meals: mealsView(app),
  community: { render: () => '<section class="panel"><h1 class="section-title">광장</h1><p class="section-description">광장을 준비하고 있어요.</p></section>' },
};

function refreshMission() {
  const previous = storage.mission;
  const coupons = storage.coupons.length;
  app.mission = updateMissions(storage, app.settings);
  if (previous !== storage.mission || coupons !== storage.coupons.length) app.save();
}

function render() {
  if (!app.stores) return;
  profileLabel.textContent = storage.nickname || '닉네임 설정';
  for (const link of document.querySelectorAll('[data-tab]')) {
    if (!profile && link.dataset.tab === app.tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  root.innerHTML = profile
    ? `<section class="panel" id="profile-form" tabindex="-1"><h1 class="section-title">닉네임 설정</h1>
       <form data-form="profile"><div class="field"><label for="nickname">사용할 닉네임</label>
       <input id="nickname" name="nickname" required maxlength="18" value="${escape(storage.nickname || '')}"></div>
       <div class="actions"><button class="button">저장</button><button type="button" data-action="close-profile" class="button secondary">닫기</button></div></form></section>`
    : views[app.tab].render();
}

function navigate() {
  const tab = location.hash.slice(1);
  app.tab = Object.hasOwn(views, tab) ? tab : 'order';
  profile = false;
  if (app.settings) refreshMission();
  render();
  window.scrollTo(0, 0);
}

root.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'close-profile') {
    profile = false;
    render();
    return;
  }
  Promise.resolve(views[app.tab].click?.(button.dataset.action, button.dataset.id))
    .catch((error) => app.notify(error.message || '잠시 후 다시 시도해 주세요.'));
});
root.addEventListener('change', (event) => {
  Promise.resolve(views[app.tab].change?.(event)).catch((error) => app.notify(error.message));
});
root.addEventListener('submit', (event) => {
  if (event.target.dataset.form !== 'profile') {
    Promise.resolve(views[app.tab].submit?.(event)).catch((error) => app.notify(error.message));
    return;
  }
  event.preventDefault();
  const nickname = new FormData(event.target).get('nickname').trim();
  if (!nickname) return;
  storage.nickname = nickname;
  app.save();
  profile = false;
  render();
});
document.getElementById('profile').addEventListener('click', () => {
  profile = !profile;
  render();
  if (profile) focusSection('profile-form');
});
window.addEventListener('hashchange', navigate);

try {
  const [config, example] = await Promise.all([request('/api/catalog'), request('/api/catalog/seongsu')]);
  Object.assign(app, config, { example });
  navigate();
} catch {
  root.innerHTML = '<div class="panel" role="alert">매장 정보를 불러오지 못했어요. 새로고침해 다시 시도해 주세요.</div>';
}
