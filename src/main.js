import './styles.css';
import { api, errorCode, initTelegram, mockMode, telegram } from './api.js';
import { copy } from './copy.js';
import { button, closeSheet, el, empty, icon, skeleton } from './ui.js';
import todayScreen from './screens/admin-today.js';
import peopleScreen from './screens/admin-people.js';
import ordersScreen from './screens/admin-orders.js';
import statsScreen from './screens/admin-stats.js';
import moreScreen from './screens/admin-more.js';
import userHome from './screens/user-home.js';
import userHistory from './screens/user-history.js';

const adminTabs = {
  today: ['Today', 'calendar', todayScreen],
  people: ['People', 'people', peopleScreen],
  history: ['History', 'history', ordersScreen],
  stats: ['Stats', 'stats', statsScreen],
  more: ['More', 'more', moreScreen],
};
const userTabs = {
  home: ['Home', 'home', userHome],
  history: ['History', 'history', userHistory],
};

const cache = new Map();
let activeTab;
let screenVersion = 0;
let activeCleanup;
let tabs = {};

const heading = el('h1', { id: 'screen-title' });
const subtitle = el('p', { hidden: true });
const screenHeader = el('div', { className: 'screen-header' }, heading, subtitle);
const outlet = el('div', { id: 'screen' });
const main = el('main', { className: 'main', 'aria-labelledby': 'screen-title' }, screenHeader, outlet);
const navigation = el('nav', { className: 'tab-bar', 'aria-label': 'Main navigation', hidden: true });
const toasts = el('div', { className: 'toast-stack', role: 'region', 'aria-label': 'Notifications' });
const dismissToast = new WeakMap();
const demoPicker = mockMode ? el('select', {
  className: 'demo-picker',
  'aria-label': 'Demo role',
  onChange: (event) => {
    const url = new URL(location.href);
    url.searchParams.set('view', event.target.value);
    location.assign(url);
  },
}, [
  ['admin', 'Demo · Admin'], ['user', 'Demo · User'],
  ['inactive', 'Demo · Paused'], ['unregistered', 'Demo · Guest'],
].map(([value, label]) => el('option', { value }, label))) : null;
if (demoPicker) {
  demoPicker.value = new URLSearchParams(location.search).get('view') || 'admin';
  if (!demoPicker.value) demoPicker.value = 'admin';
}

document.querySelector('#app').append(
  el('div', { className: 'shell' },
    el('header', { className: 'app-header' },
      el('div', { className: 'brand' },
        el('span', { className: 'brand-icon' }, icon('food', 22)),
        el('span', {}, 'Food Tracker')),
      demoPicker),
    main,
    navigation),
  toasts,
);

const app = {
  me: null,
  go,
  setTitle(title, detail = '') {
    heading.textContent = title;
    subtitle.textContent = detail;
    subtitle.hidden = !detail;
  },
  query(name, input = {}, { fresh = false } = {}) {
    const key = JSON.stringify([name, input]);
    const cached = cache.get(key);
    if (!fresh && cached?.expiresAt > Date.now()) return cached.result;
    if (cache.size >= 60) cache.delete(cache.keys().next().value);
    const result = api(name, input).catch((error) => {
      if (cache.get(key)?.result === result) cache.delete(key);
      throw error;
    });
    cache.set(key, { result, expiresAt: Date.now() + 45_000 });
    return result;
  },
  async mutate(name, input = {}) {
    const response = await api(name, input);
    cache.clear();
    return response;
  },
  notify(message, { action, label = 'Undo' } = {}) {
    const node = el('div', { className: 'toast' }, el('span', { role: 'status' }, message));
    const remove = () => {
      clearTimeout(timer);
      node.remove();
    };
    const timer = setTimeout(remove, action ? 12_000 : 4_000);
    dismissToast.set(node, remove);
    if (action) node.append(button(label, {
      className: 'toast-action',
      onClick: async () => {
        remove();
        try {
          await action();
        } catch (error) {
          app.error(error);
        }
      },
    }));
    node.append(button(null, { icon: 'close', 'aria-label': 'Dismiss notification', className: 'toast-close', onClick: remove }));
    const sheet = document.querySelector('.sheet[open] .sheet-panel');
    const destination = sheet ?? toasts;
    const existing = destination.querySelectorAll(':scope > .toast');
    if (existing.length >= (sheet ? 1 : 2)) dismissToast.get(existing[0])?.();
    destination.append(node);
  },
  error(error, options) {
    const code = errorCode(error);
    if (code === 'INACTIVE' && app.me?.state === 'USER') {
      blocked('INACTIVE');
      return;
    }
    if (code === 'NOT_REGISTERED' && app.me?.state === 'USER') {
      blocked('NOT_REGISTERED');
      return;
    }
    app.notify(errorText(error), options);
    app.haptic('error');
  },
  haptic(kind = 'selection') {
    const tg = telegram();
    const feedback = tg?.initData ? tg.HapticFeedback : null;
    if (kind === 'selection') feedback?.selectionChanged();
    else feedback?.notificationOccurred(kind);
  },
  confirm(message) {
    const tg = telegram();
    if (tg?.initData && tg.showConfirm && tg.isVersionAtLeast?.('6.2')) {
      return new Promise((resolve) => {
        try {
          tg.showConfirm(message, resolve);
        } catch {
          resolve(window.confirm(message));
        }
      });
    }
    return Promise.resolve(window.confirm(message));
  },
};

function errorText(error) {
  if (!navigator.onLine) return copy.offline;
  if (error?.type === 'ENDPOINT_ERROR' && error.message) return error.message;
  return copy.error;
}

function detach() {
  closeSheet();
  activeCleanup?.();
  activeCleanup = undefined;
  screenVersion += 1;
}

function go(tab) {
  if (!Object.hasOwn(tabs, tab) || tab === activeTab) return;
  detach();
  activeTab = tab;
  const version = screenVersion;
  const [label, , render] = tabs[tab];
  app.setTitle(label);
  const target = el('section', { className: `screen screen--${tab}`, 'aria-labelledby': 'screen-title' });
  outlet.replaceChildren(target);
  navigation.replaceChildren(...Object.entries(tabs).map(([key, [label, glyph]]) => el('button', {
    type: 'button',
    className: 'tab',
    'aria-current': key === tab ? 'page' : undefined,
    onClick: () => go(key),
  }, el('span', { className: 'tab-icon' }, icon(glyph, 20)), el('span', {}, label))));
  const screenApp = {
    ...app,
    setTitle: (title, detail) => {
      if (version === screenVersion) app.setTitle(title, detail);
    },
  };
  activeCleanup = render(target, screenApp);
  window.scrollTo(0, 0);
}

function blocked(state) {
  detach();
  activeTab = undefined;
  navigation.hidden = true;
  tabs = {};
  const messages = {
    UNAUTHORIZED: ['Open in Telegram', copy.telegramOnly, 'telegram'],
    INACTIVE: ['On a snack break', copy.inactive, 'pause'],
    NOT_REGISTERED: ['Invite needed', copy.notRegistered, 'lock'],
  };
  const [title, detail, glyph] = messages[state] ?? messages.NOT_REGISTERED;
  screenHeader.hidden = true;
  const blockedCard = empty(title, detail, glyph, 'h1');
  blockedCard.querySelector('h1').id = 'blocked-title';
  main.setAttribute('aria-labelledby', 'blocked-title');
  outlet.replaceChildren(blockedCard);
}

async function boot() {
  cache.clear();
  navigation.hidden = true;
  screenHeader.hidden = false;
  main.setAttribute('aria-labelledby', 'screen-title');
  app.setTitle(copy.loading);
  outlet.replaceChildren(skeleton(4));
  try {
    await initTelegram();
    app.me = await app.query('me');
  } catch (error) {
    if (errorCode(error) === 'UNAUTHORIZED') {
      blocked('UNAUTHORIZED');
      return;
    }
    app.setTitle('Food Tracker');
    outlet.replaceChildren(
      empty('Couldn’t load the tracker', errorText(error), 'refresh'),
      button('Try again', { className: 'button--primary', icon: 'refresh', onClick: boot }));
    return;
  }

  if (!['ADMIN', 'USER'].includes(app.me.state)) {
    blocked(app.me.state);
    return;
  }
  tabs = app.me.state === 'ADMIN' ? adminTabs : userTabs;
  navigation.hidden = false;
  go(Object.keys(tabs)[0]);
}

void boot();
