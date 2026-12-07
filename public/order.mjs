import { escape, focusSection, photo, request, won } from './common.mjs';

const priceLine = (label, value) => `<div class="price-line"><span>${label}</span><strong>${value}</strong></div>`;

export function orderView(app) {
  let catalog;
  let mainId;
  let sideId;
  let couponId;
  let orderId;
  let screen = 'select';
  let warning = '';
  let substitute;
  let quote;
  let busy = false;
  let selecting = 0;

  const main = () => catalog?.mains.find(({ id }) => id === mainId);
  const options = () => catalog?.recommendations[mainId];
  const selected = () => options()?.available.find(({ side }) => side.id === sideId);
  const coupons = () => app.data.coupons.filter((coupon) => !coupon.redeemed && coupon.expiresAt > Date.now());
  const coupon = () => coupons().find(({ id }) => id === couponId);
  const price = () => {
    if (quote) return quote;
    const base = selected()?.price;
    if (!base) return null;
    const discount = Math.min(coupon()?.amount ?? 0, base.total);
    return { ...base, coupon: discount, payable: base.total - discount };
  };

  function renderFeature() {
    const example = app.example;
    if (!example) return '';
    const { side, price: value } = example.recommendations.chicken.available[0];
    const lunch = example.mains.find(({ id }) => id === 'chicken');
    return `<aside class="panel feature">
      <h2 class="panel-title">오늘의 추천 조합</h2>
      <div class="feature-photos">${photo(lunch)}${photo(side)}</div>
      <h3>${lunch.name} + ${side.name}</h3>
      <div class="feature-total"><span class="off">세트 ${app.settings.discountPercent}% 할인</span><strong>${won(value.total)}</strong></div>
      <button type="button" class="text-button" data-action="example">성수점에서 이 조합 보기 <span aria-hidden="true">→</span></button>
    </aside>`;
  }

  function renderFlow() {
    if (!catalog) return '';
    return `<div class="order-layout flow" id="menu-flow" tabindex="-1">
      <div>
        <h2 class="section-title">기본 메뉴를 골라보세요</h2>
        <p class="section-description">${catalog.store.name} 재고를 기준으로 보여드려요.</p>
        <div class="choices" aria-label="기본 메뉴">
          ${catalog.mains.map((item) => `<button class="choice" data-action="main" data-id="${item.id}" aria-pressed="${mainId === item.id}" ${item.stock !== 'available' ? 'disabled' : ''}>
            ${photo(item)}<span class="choice-text"><strong>${item.name}</strong><small>${item.stock === 'available' ? '기본 메뉴' : '구매 불가'}</small></span><span class="choice-price">${won(item.price)}</span>
          </button>`).join('')}
        </div>
        ${main() ? renderSides() : ''}
      </div>
      ${renderPrice()}
    </div>`;
  }

  function renderSides() {
    const { available, unavailable } = options();
    return `<section class="flow" id="side-flow" tabindex="-1">
        <h2 class="section-title">무엇을 곁들일까요?</h2>
        <p class="section-description">세트 할인 후 추가금이 낮은 순이에요.</p>
        <div class="choices" aria-label="곁들임 메뉴">
          ${available.map(({ side, price }) => `<button class="choice" data-action="side" data-id="${side.id}" aria-pressed="${sideId === side.id}">
            ${photo(side)}<span class="choice-text"><strong>${side.name}</strong><small>세트 ${won(price.total)}</small></span><span class="choice-price">${price.extra >= 0 ? '+' : ''}${won(price.extra)}</span>
          </button>`).join('')}
          ${unavailable.map(({ side }) => `<div class="choice unavailable">${photo(side)}<span class="choice-text"><strong>${side.name}</strong></span><small>${side.stock === 'unknown' ? '재고 미확인' : '품절'}</small></div>`).join('')}
        </div>
      </section>`;
  }

  function renderPrice() {
    const value = price();
    if (!value) return `<aside class="panel" aria-live="polite"><h2 class="panel-title">내 조합</h2><p class="section-description">기본 메뉴와 곁들임을 선택하면 가격을 볼 수 있어요.</p></aside>`;
    return `<aside class="panel" id="summary" tabindex="-1">
      <h2 class="panel-title">${screen === 'checkout' ? '가상 결제 확인' : '내 조합'}</h2>
      <p class="section-description">${main().name} + ${selected().side.name}</p>
      <div class="price-lines">
        ${priceLine('기본 메뉴 단품가', won(value.main))}
        ${priceLine('조합 정상가', won(value.regular))}
        ${priceLine('세트 할인', `−${won(value.discount)}`)}
        ${priceLine('세트가', won(value.total))}
        ${priceLine('기본 메뉴 대비 추가금', won(value.extra))}
        ${screen === 'checkout' && value.coupon ? priceLine('미션 쿠폰', `−${won(value.coupon)}`) : ''}
      </div>
      ${screen === 'checkout' && coupons().length ? `<div class="field"><label for="coupon">미션 쿠폰 적용</label><select id="coupon">
        <option value="">쿠폰 사용 안 함</option>
        ${coupons().map((item) => `<option value="${item.id}" ${couponId === item.id ? 'selected' : ''}>${won(item.amount)} 할인 쿠폰</option>`).join('')}
        </select></div>` : ''}
      ${warning ? `<p class="callout error" role="alert">${escape(warning)}</p>` : ''}
      ${substitute ? `<button class="button secondary full" data-action="replace">${escape(substitute.name)}로 변경 · ${won(substitute.price.extra)} 추가</button>` : ''}
      <div class="summary-total"><span>${screen === 'checkout' ? '결제 예정액' : '세트가'}</span><strong data-price>${won(value.payable)}</strong></div>
      ${screen === 'checkout'
        ? `<button class="button full" data-action="pay" ${busy || substitute ? 'disabled' : ''}>${busy ? '결제 확인 중…' : '가상 결제하기'}</button>
           <button class="text-button" data-action="edit">조합 수정</button>`
        : '<button class="button full" data-action="checkout">가상 결제로 이동 <span aria-hidden="true">→</span></button>'}
    </aside>`;
  }

  function renderOrder(order) {
    const received = Boolean(order.receivedAt);
    return `<section class="panel receipt flow" id="receipt" tabindex="-1">
      <h2 class="section-title">${received ? '수령을 완료했어요' : '가상 결제를 완료했어요'}</h2>
      <p class="section-description">${order.main.name} + ${order.side.name}</p>
      <div class="price-lines">${priceLine('주문번호', order.id.slice(0, 8).toUpperCase())}
      ${priceLine('수령 매장', order.store.name)}${priceLine('가상 결제 금액', won(order.price.payable))}</div>
      <div class="actions">
        ${received
          ? `<button class="button" data-action="log-order" ${app.data.meals.some((meal) => meal.orderId === order.id) ? 'disabled' : ''}>식사 기록에 추가</button>`
          : '<button class="button" data-action="receive">가상 수령 완료</button>'}
        <button class="button secondary" data-action="new">다른 조합 찾기</button>
      </div>
    </section>`;
  }

  function render() {
    const order = app.data.orders.find(({ id }) => id === orderId);
    if (order) return renderOrder(order);
    const outstanding = app.data.orders.find((order) => !order.receivedAt);
    return `<section class="hero" aria-labelledby="order-title">
      <div class="hero-copy">
        <p class="hero-kicker">편의점 한 끼 추천</p>
        <h1 id="order-title">오늘 한 끼,<br>가볍게 곁들여요.</h1>
        <p class="hero-description">좋아하는 메뉴에 채소나 과일을 한 가지 더.<br>세트 할인으로 더 가볍게 담아보세요.</p>
        <button class="button" data-action="jump">내 조합 찾기 <span aria-hidden="true">→</span></button>
      </div>
      ${photo({ photo: 'lunchbox' }, 'hero-image')}
    </section>
    ${outstanding ? '<div class="callout row-between"><span>수령을 기다리는 가상 주문이 있어요.</span><button class="text-button" data-action="outstanding">주문 보기</button></div>' : ''}
    <div class="order-layout">
      <section id="stores" tabindex="-1">
        <h2 class="section-title">어느 매장에서 드실래요?</h2>
        <p class="section-description">가상 매장을 선택하면 구매할 수 있는 메뉴를 보여드려요.</p>
        <div class="store-list">
          ${app.stores.map((store) => `<button class="store-row" data-action="store" data-id="${store.id}" aria-pressed="${catalog?.store.id === store.id}">
            <span class="store-icon" aria-hidden="true"><i></i></span>
            <span class="store-text"><strong>${store.name}</strong><small>${store.area} · ${store.landmark}</small></span>
            <span class="arrow" aria-hidden="true">›</span>
          </button>`).join('')}
        </div>
      </section>
      ${renderFeature()}
    </div>
    ${renderFlow()}`;
  }

  function clearCheckout() {
    screen = 'select';
    warning = '';
    substitute = null;
    quote = null;
    couponId = null;
  }

  async function selectStore(id, fromExample) {
    const selection = ++selecting;
    const next = await request(`/api/catalog/${id}`);
    if (selection !== selecting || app.tab !== 'order') return;
    catalog = next;
    mainId = fromExample ? 'chicken' : null;
    sideId = fromExample ? next.recommendations.chicken.available[0]?.side.id : null;
    clearCheckout();
    app.render();
    focusSection(fromExample ? 'side-flow' : 'menu-flow');
  }

  async function pay() {
    if (busy) return;
    busy = true;
    warning = '';
    const applied = coupon();
    const payload = { storeId: catalog.store.id, mainId, sideId, expected: price(), coupon: applied };
    app.render();
    try {
      const order = await request('/api/orders', { method: 'POST', body: payload });
      if (applied) applied.redeemed = true;
      app.data.orders.unshift(order);
      orderId = order.id;
      app.save();
      focusSection('receipt');
    } catch (error) {
      warning = error.message;
      const result = error.result;
      substitute = result?.replacement;
      quote = result?.price;
      if (result && 'replacement' in result && !substitute) {
        const next = await request(`/api/catalog/${catalog.store.id}`).catch(() => null);
        if (next) {
          catalog = next;
          if (!selected()) {
            clearCheckout();
            app.notify('구매할 수 있는 곁들임을 다시 골라주세요.');
          }
        }
      }
      focusSection('summary');
    } finally {
      busy = false;
      app.render();
    }
  }

  async function acceptReplacement() {
    const id = substitute.id;
    catalog = await request(`/api/catalog/${catalog.store.id}`);
    sideId = id;
    clearCheckout();
    screen = 'checkout';
    app.render();
    if (selected()) focusSection('summary');
    else {
      app.notify('재고가 바뀌었어요. 구매할 수 있는 곁들임을 다시 골라주세요.');
      focusSection('side-flow');
    }
  }

  async function click(action, id) {
    if (busy) return;
    switch (action) {
      case 'jump': focusSection('stores'); return;
      case 'store': return selectStore(id, false);
      case 'example': return selectStore('seongsu', true);
      case 'main': mainId = id; sideId = null; clearCheckout(); focusSection('side-flow'); break;
      case 'side': sideId = id; clearCheckout(); focusSection('summary'); break;
      case 'edit': clearCheckout(); focusSection('side-flow'); break;
      case 'checkout': screen = 'checkout'; focusSection('summary'); break;
      case 'replace': return acceptReplacement();
      case 'pay': return pay();
      case 'outstanding': orderId = app.data.orders.find((order) => !order.receivedAt)?.id; focusSection('receipt'); break;
      case 'receive': {
        const order = app.data.orders.find(({ id }) => id === orderId);
        order.receivedAt ??= Date.now();
        app.save();
        focusSection('receipt');
        break;
      }
      case 'log-order': app.logOrder(app.data.orders.find(({ id }) => id === orderId)); return;
      case 'new': orderId = null; catalog = null; clearCheckout(); focusSection('stores'); break;
      default: return;
    }
    app.render();
  }

  function change(event) {
    if (event.target.id === 'coupon') {
      couponId = event.target.value;
      quote = null;
      warning = '';
      app.render();
      document.getElementById('coupon')?.focus();
    }
  }
  return { render, click, change };
}
