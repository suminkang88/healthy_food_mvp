export const settings = Object.freeze({
  discountPercent: 10,
  couponAmount: 500,
  couponDays: 7,
  missionTarget: 2,
});

export const stores = [
  { id: 'seongsu', name: '성수점', area: '서울 성동구', landmark: '성수역 3번 출구' },
  { id: 'yeonnam', name: '연남점', area: '서울 마포구', landmark: '경의선숲길 입구' },
  { id: 'gangnam', name: '강남점', area: '서울 강남구', landmark: '강남역 11번 출구' },
];

export const mains = [
  { id: 'chicken', name: '간장 닭고기 도시락', price: 5000, photo: 'lunchbox', groups: ['grain', 'protein'], sides: ['salad', 'fruit', 'carrots'] },
  { id: 'gimbap', name: '참치마요 삼각김밥', price: 1700, photo: 'gimbap', groups: ['grain', 'protein'], sides: ['fruit', 'salad', 'carrots'] },
];

export const sides = [
  { id: 'salad', name: '한 컵 그린 샐러드', price: 2000, photo: 'salad', group: 'vegetable' },
  { id: 'fruit', name: '한 컵 모둠 과일', price: 2300, photo: 'fruit', group: 'fruit' },
  { id: 'carrots', name: '당근 스틱', price: 2000, photo: '', group: 'vegetable' },
];

const inventory = {
  seongsu: { chicken: 'available', gimbap: 'available', salad: 'available', fruit: 'available', carrots: 'unknown' },
  yeonnam: { chicken: 'available', gimbap: 'available', salad: 'sold-out', fruit: 'available', carrots: 'available' },
  gangnam: { chicken: 'available', gimbap: 'available', salad: 'available', fruit: 'unknown', carrots: 'available' },
};

export function storeCatalog(storeId) {
  const store = stores.find(({ id }) => id === storeId);
  if (!store) return null;
  const stock = inventory[storeId];
  return {
    store,
    mains: mains.map((main) => ({ ...main, stock: stock[main.id] })),
    sides: sides.map((side) => ({ ...side, stock: stock[side.id] })),
  };
}
