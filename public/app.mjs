import { escape, focusSection, load, request, save } from './common.mjs';
import { orderView } from './order.mjs';
import { mealsView } from './meals.mjs';
import { updateMissions } from './meal-data.mjs';
import { communityView } from './community.mjs';

const root = document.getElementById('app');
const toast = document.getElementById('toast');
const profileLabel = document.getElementById('profile-label');
const storage = load();
let toastTimer;
let profile = false;
let profileBusy = false;
let rankUpdate = Promise.resolve();

const app = {
  data: storage,
  tab: 'order',
  get profileOpen() { return profile; },
  save: () => save(storage),
  render,
  openProfile() {
    profile = true;
    render();
    focusSection('profile-form');
  },
  syncRank(nickname = storage.nickname) {
    if (!nickname || !storage.deviceKey) return Promise.resolve();
    const { week, count, target } = app.mission;
    return queueRank(() => request('/api/community/profile', {
      method: 'PUT', headers: deviceHeaders(), body: { nickname, week, count, target },
    }));
  },
  shareMeal: (id) => views.community.share(id),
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
    updateRank();
  },
  removeMeal(id) {
    storage.meals = storage.meals.filter((entry) => entry.id !== id);
    refreshMission();
    app.save();
    updateRank();
  },
};

const views = {
  order: orderView(app),
  meals: mealsView(app),
  community: communityView(app),
};

function deviceHeaders() {
  return { 'X-Device-Key': storage.deviceKey };
}

function queueRank(action) {
  const next = rankUpdate.catch(() => {}).then(action);
  rankUpdate = next;
  return next;
}

function updateRank() {
  return app.syncRank().catch(() => {
    app.notify('공개 랭크를 갱신하지 못했어요. 광장을 다시 열면 재시도해요.');
  });
}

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
    ? `<section class="panel profile-panel" id="profile-form" tabindex="-1"><h1 class="section-title">닉네임 설정</h1>
       <p class="section-description">닉네임을 저장하면 이번 주 개인 랭크에 자동 참여해요. 닉네임과 주간 미션 달성률이 광장에 공개됩니다.</p>
       <form data-form="profile"><div class="field"><label for="nickname">사용할 닉네임</label>
       <input id="nickname" name="nickname" required maxlength="18" value="${escape(storage.nickname || '')}"></div>
       <div class="actions"><button class="button">저장하고 랭크 참여</button><button type="button" data-action="close-profile" class="button secondary">닫기</button></div></form>
       ${storage.nickname ? '<button type="button" class="text-button" data-action="delete-profile">공개 닉네임·랭크·게시물 삭제</button>' : ''}</section>`
    : views[app.tab].render();
}

function navigate() {
  const tab = location.hash.slice(1);
  app.tab = Object.hasOwn(views, tab) ? tab : 'order';
  profile = false;
  if (app.settings) refreshMission();
  render();
  if (app.tab === 'community' && app.settings) updateRank().then(views.community.load);
  window.scrollTo(0, 0);
}

root.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'close-profile') {
    if (profileBusy) return;
    profile = false;
    render();
    return;
  }
  if (button.dataset.action === 'delete-profile') {
    if (profileBusy || !window.confirm('공개 닉네임과 랭크 참여 정보, 광장에 올린 내 게시물을 모두 삭제할까요?')) return;
    profileBusy = true;
    try {
      await queueRank(() => request('/api/community/profile', { method: 'DELETE', headers: deviceHeaders() }));
      delete storage.nickname;
      app.save();
      profile = false;
      app.notify('공개 프로필과 게시물을 삭제했어요.');
      if (app.tab === 'community') await views.community.load();
      else render();
    } catch (error) {
      app.notify(error.message);
    } finally {
      profileBusy = false;
    }
    return;
  }
  Promise.resolve(views[app.tab].click?.(button.dataset.action, button.dataset.id))
    .catch((error) => app.notify(error.message || '잠시 후 다시 시도해 주세요.'));
});
root.addEventListener('change', (event) => {
  Promise.resolve(views[app.tab].change?.(event)).catch((error) => app.notify(error.message));
});
root.addEventListener('submit', async (event) => {
  if (event.target.dataset.form !== 'profile') {
    Promise.resolve(views[app.tab].submit?.(event)).catch((error) => app.notify(error.message));
    return;
  }
  event.preventDefault();
  const nickname = new FormData(event.target).get('nickname').trim();
  if (!nickname || profileBusy) return;
  profileBusy = true;
  const submitter = event.submitter;
  if (submitter) submitter.disabled = true;
  try {
    if (!storage.deviceKey) {
      storage.deviceKey = Array.from(crypto.getRandomValues(new Uint8Array(32)), (value) => value.toString(16).padStart(2, '0')).join('');
      app.save();
    }
    refreshMission();
    await app.syncRank(nickname);
    storage.nickname = nickname;
    app.save();
    profile = false;
    app.notify('닉네임을 저장하고 랭크에 참여했어요.');
    if (app.tab === 'community') await views.community.load();
    else render();
  } catch (error) {
    app.notify(error.message);
  } finally {
    if (submitter) submitter.disabled = false;
    profileBusy = false;
  }
});
document.getElementById('profile').addEventListener('click', () => {
  if (profileBusy) return;
  if (!profile) app.openProfile();
  else {
    profile = false;
    render();
  }
});
window.addEventListener('hashchange', navigate);

try {
  const [config, example] = await Promise.all([request('/api/catalog'), request('/api/catalog/seongsu')]);
  Object.assign(app, config, { example });
  navigate();
} catch {
  root.innerHTML = '<div class="panel" role="alert">매장 정보를 불러오지 못했어요. 새로고침해 다시 시도해 주세요.</div>';
}
