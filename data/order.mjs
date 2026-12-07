import { settings, storeCatalog } from './catalog.mjs';

export function priceSet(mainPrice, sidePrice, couponAmount = 0, percent = settings.discountPercent) {
  const regular = mainPrice + sidePrice;
  const discount = Math.floor(regular * percent / 100);
  const total = regular - discount;
  const coupon = Math.min(couponAmount, total);
  return { main: mainPrice, regular, discount, total, extra: total - mainPrice, coupon, payable: total - coupon };
}

export function recommendations(catalog, main) {
  const ranked = main.sides
    .map((id) => catalog.sides.find((side) => side.id === id))
    .filter(Boolean)
    .map((side) => ({ side, price: priceSet(main.price, side.price) }));
  return {
    available: ranked.filter(({ side }) => side.stock === 'available')
      .sort((a, b) => a.price.extra - b.price.extra),
    unavailable: ranked.filter(({ side }) => side.stock !== 'available'),
  };
}

export function replacement(available, extra) {
  return available.reduce((closest, option) => {
    if (!closest || Math.abs(option.price.extra - extra) < Math.abs(closest.price.extra - extra)) {
      return option;
    }
    return closest;
  }, null);
}

export function checkOrder({ storeId, mainId, sideId, expected, coupon }, now = Date.now()) {
  const catalog = storeCatalog(storeId);
  const main = catalog?.mains.find(({ id }) => id === mainId);
  if (!main || main.stock !== 'available') {
    return { error: '선택한 메뉴를 구매할 수 없어요. 매장과 메뉴를 다시 선택해 주세요.' };
  }

  const { available } = recommendations(catalog, main);
  const chosen = available.find(({ side }) => side.id === sideId);
  if (!chosen) {
    const fallback = replacement(available, expected.extra);
    return {
      error: '선택한 곁들임의 재고가 바뀌었어요.',
      replacement: fallback ? { id: fallback.side.id, name: fallback.side.name, price: fallback.price } : null,
    };
  }
  if (coupon && (!Number.isFinite(coupon.expiresAt) || coupon.expiresAt <= now ||
    coupon.redeemed || coupon.amount !== settings.couponAmount)) {
    return { error: '쿠폰을 사용할 수 없어요. 쿠폰을 해제하고 다시 확인해 주세요.' };
  }

  const price = priceSet(main.price, chosen.side.price, coupon?.amount ?? 0);
  if (Object.keys(price).some((key) => price[key] !== expected[key])) {
    return { error: '가격이 바뀌었어요. 새 금액을 확인해 주세요.', price };
  }
  return { store: catalog.store, main, side: chosen.side, price };
}
