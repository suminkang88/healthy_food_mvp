import { escape, focusSection, request } from './common.mjs';
import { balance, foodGroups } from './meal-data.mjs';
import { getPhoto } from './photo-store.mjs';

const date = (at) => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' }).format(at);
const menuCard = (meal, score) => `<div class="row-between">
    <h3>${escape(meal.menu || meal.name)}</h3><strong class="score">${score}<small> / 100점</small></strong>
  </div>
  ${meal.estimated ? '<p class="section-description">사진 기반 추정</p>' : ''}
  <div class="chips">${meal.groups.map((id) => `<span class="chip">${foodGroups[id].name}</span>`).join('')}</div>`;

export function communityView(app) {
  let data;
  let error = '';
  let loading = false;
  let loadSequence = 0;
  let draft;
  let busy = false;

  function headers() {
    if (!app.data.deviceKey) return {};
    return { 'X-Device-Key': app.data.deviceKey };
  }

  async function load() {
    const sequence = ++loadSequence;
    loading = true;
    error = '';
    if (app.tab === 'community' && !app.profileOpen) app.render();
    try {
      const result = await request('/api/community', { headers: headers() });
      if (sequence === loadSequence) data = result;
    } catch {
      if (sequence === loadSequence) error = '광장을 열지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
    } finally {
      if (sequence === loadSequence) {
        loading = false;
        if (app.tab === 'community' && !app.profileOpen) app.render();
      }
    }
  }

  async function share(id) {
    if (!app.data.nickname) {
      app.openProfile();
      app.notify('광장에 공유하려면 닉네임을 설정해 주세요.');
      return;
    }
    const meal = app.data.meals.find((entry) => entry.id === id);
    if (!meal) return;
    draft = { meal, photo: meal.hasPhoto ? await getPhoto(id) : null };
    if (app.tab === 'community') app.render();
    else location.hash = 'community';
    focusSection('share-form');
  }

  function renderShare() {
    return `<form class="panel share-form" id="share-form" data-form="share" tabindex="-1">
      <h2 class="panel-title">광장에 올릴 카드</h2>
      <p class="section-description">${escape(app.data.nickname)} 님의 이름으로 메뉴와 균형 점수가 공개돼요.</p>
      <div class="callout">${menuCard(draft.meal, balance(draft.meal.groups))}</div>
      ${draft.photo ? `<div class="photo-preview"><img src="${draft.photo}" alt="함께 공개할 수 있는 식사 사진">
        <label class="checkbox-line"><input type="checkbox" name="photo"> 식사 사진도 공개하기</label></div>` : ''}
      <div class="actions"><button class="button" ${busy ? 'disabled' : ''}>광장에 게시</button>
        <button type="button" class="button secondary" data-action="cancel-share" ${busy ? 'disabled' : ''}>취소</button></div>
    </form>`;
  }

  function renderRank() {
    const personal = data?.personal;
    const ranking = data?.leaderboard || [];
    return `<aside class="panel feature"><h2 class="panel-title">이번 주 개인 랭크</h2>
      <p class="section-description">${data ? `${data.week} 시작 주간 · 미션 달성률 기준` : '미션 달성률 기준'}</p>
      ${personal ? `<div class="callout row-between"><strong>내 순위 ${personal.rank}위</strong><strong>${personal.progress}%</strong></div>` : ''}
      ${!app.data.nickname ? '<button type="button" data-action="community-profile" class="text-button">닉네임을 설정하고 참여하기</button>' : ''}
      ${ranking.length ? `<ol class="rank-list">${ranking.map((rank) => `<li>
        <span class="rank-number">${rank.rank}위</span><span class="rank-name">${escape(rank.nickname)}${rank.mine ? ' <span class="chip">나</span>' : ''}</span>
        <strong>${rank.progress}%</strong></li>`).join('')}</ol>` : data ? '<p class="section-description">이번 주 첫 참여를 기다리고 있어요.</p>' : ''}
    </aside>`;
  }

  function render() {
    const posts = data?.posts || [];
    return `<section class="section-heading"><div><h1>광장</h1><p class="section-description">다른 사람의 식사 조합을 보고 내 기록도 공유해요.</p></div>
      <a href="#meals" class="button secondary">내 식사 기록</a></section>
    ${draft && app.data.nickname ? renderShare() : ''}
    ${error ? `<div class="callout error row-between" role="alert"><span>${error}</span><button type="button" class="text-button" data-action="reload-community">다시 시도</button></div>` : ''}
    <div class="order-layout">
      <section><h2 class="section-title">공유된 식사</h2>
        ${posts.length ? `<div class="choices">${posts.map((post) => `<article class="panel meal-card">
          <p class="section-description post-byline">${escape(post.nickname)} · ${date(post.at)}</p>
          ${menuCard(post, post.score)}
          ${post.photo ? `<img class="post-photo" src="${post.photo}" alt="공유된 식사 사진" loading="lazy">` : ''}
          ${post.mine ? `<button type="button" class="text-button" data-action="delete-post" data-id="${post.id}">게시물 삭제</button>` : ''}
        </article>`).join('')}</div>` : `<p class="panel empty">${loading ? '광장을 불러오는 중이에요.' : '아직 공유된 식사가 없어요.'}</p>`}
      </section>
      ${renderRank()}
    </div>`;
  }

  async function submit(event) {
    if (event.target.dataset.form !== 'share') return;
    event.preventDefault();
    if (busy || !draft) return;
    const includePhoto = new FormData(event.target).has('photo');
    const { meal, photo } = draft;
    busy = true;
    event.target.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    try {
      await app.syncRank();
      await request('/api/community/posts', { method: 'POST', headers: headers(), body: {
        menu: meal.name, groups: meal.groups, estimated: meal.estimated,
        ...(includePhoto && photo && { photo }),
      } });
      draft = null;
      app.notify('광장에 게시했어요.');
      await load();
    } finally {
      busy = false;
      app.render();
    }
  }

  async function click(action, id) {
    switch (action) {
      case 'community-profile': app.openProfile(); break;
      case 'cancel-share': draft = null; app.render(); break;
      case 'reload-community': return load();
      case 'delete-post':
        if (!window.confirm('이 게시물을 광장에서 삭제할까요?')) return;
        await request(`/api/community/posts/${id}`, { method: 'DELETE', headers: headers() });
        app.notify('게시물을 삭제했어요.');
        await load();
        break;
      default: break;
    }
  }
  return { render, load, share, submit, click };
}
