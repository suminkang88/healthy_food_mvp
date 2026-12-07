export const won = (value) => `${new Intl.NumberFormat('ko-KR').format(value)}원`;
export const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
export const photo = (item, extra = '') => item.photo
  ? `<span class="food-photo food-${item.photo} ${extra}" aria-hidden="true"></span>`
  : '';

export async function request(path, { body, ...init } = {}) {
  const response = await fetch(path, {
    ...init,
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...init.headers },
    ...(body && { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { result, status: response.status });
  return result;
}

export function load() {
  try {
    return { orders: [], meals: [], coupons: [], ...JSON.parse(localStorage.getItem('gyeotdeulim')) };
  } catch {
    return { orders: [], meals: [], coupons: [] };
  }
}

export function save(state) {
  localStorage.setItem('gyeotdeulim', JSON.stringify(state));
}

export function focusSection(id) {
  requestAnimationFrame(() => {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  });
}
