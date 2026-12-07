const library = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1';
const model = 'juan1211/pratos-convnext-tiny-food101';
const revision = '2f29e0eab1496f94cff2c54d1841cdce23dd23cb';
let classifier;

const knownFoods = {
  caesar_salad: ['시저 샐러드', ['vegetable']],
  greek_salad: ['그릭 샐러드', ['vegetable']],
  apple_pie: ['애플파이', ['grain', 'fruit']],
  fried_rice: ['볶음밥', ['grain']],
  sushi: ['초밥', ['grain', 'protein']],
  sashimi: ['회', ['protein']],
  fried_calamari: ['오징어튀김', ['protein']],
  ramen: ['라멘', ['grain']],
  gyoza: ['만두', ['grain', 'protein']],
  grilled_salmon: ['연어구이', ['protein']],
  grilled_cheese_sandwich: ['치즈 샌드위치', ['grain', 'protein']],
  chicken_wings: ['닭날개', ['protein']],
  chicken_curry: ['치킨 카레', ['grain', 'protein']],
  steak: ['스테이크', ['protein']],
  omelette: ['오믈렛', ['protein']],
  pho: ['쌀국수', ['grain']],
  pizza: ['피자', ['grain']],
  hamburger: ['햄버거', ['grain', 'protein']],
  french_fries: ['감자튀김', []],
  edamame: ['풋콩', ['protein']],
  miso_soup: ['미소 된장국', []],
  pad_thai: ['팟타이', ['grain']],
  tacos: ['타코', ['grain', 'protein']],
  pancakes: ['팬케이크', ['grain']],
  hot_dog: ['핫도그', ['grain', 'protein']],
  spaghetti_bolognese: ['볼로네제 스파게티', ['grain', 'protein']],
  spaghetti_carbonara: ['까르보나라', ['grain']],
};

export async function classifyPhoto(url) {
  if (!classifier) {
    classifier = import(library).then(({ env, pipeline }) => {
      env.allowLocalModels = false;
      env.backends.onnx.wasm.numThreads = 1;
      return pipeline('image-classification', model, { device: 'wasm', dtype: 'q8', revision });
    }).catch((error) => {
      classifier = null;
      throw error;
    });
  }
  const classify = await classifier;
  const predictions = await classify(url, { top_k: 3 });
  return predictions.map(({ label, score }) => {
    const normalized = label.toLowerCase().replaceAll(' ', '_');
    const [name, groups] = knownFoods[normalized] ?? [label.replaceAll('_', ' '), []];
    return { name, groups, confidence: Math.round(score * 100) };
  });
}

export async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw new Error('15MB 이하의 JPG, PNG 또는 WebP 사진을 선택해 주세요.');
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('사진을 열지 못했어요. 다른 파일을 선택해 주세요.');
  }
  try {
    const multiplier = Math.min(1, 720 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * multiplier));
    canvas.height = Math.max(1, Math.round(bitmap.height * multiplier));
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    bitmap.close();
  }
}
