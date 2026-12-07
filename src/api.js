export const mockMode = import.meta.env.VITE_MOCK === '1';

export function telegram() {
  return window.Telegram?.WebApp;
}

export async function initTelegram() {
  if (!mockMode && !telegram()) {
    const script = document.getElementById('telegram-web-app');
    if (script && document.readyState !== 'complete') {
      await new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
    }
  }
  const tg = telegram();
  tg?.ready();
  tg?.expand();
  if (tg?.initData) {
    const updateTheme = () => { document.documentElement.dataset.tgTheme = tg.colorScheme; };
    updateTheme();
    tg.onEvent?.('themeChanged', updateTheme);
  }
  return tg;
}

export function api(name, input = {}) {
  if (mockMode) return import('./mock.js').then((mock) => mock.call(name, input));

  const tg = telegram();
  if (!tg?.Serverless || !tg.initData) {
    return Promise.reject({ type: 'UNAUTHORIZED' });
  }
  return new Promise((resolve, reject) => {
    tg.Serverless.call(name, input, (error, response) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

export function errorCode(error) {
  return error?.parameters?.code ?? error?.type;
}
