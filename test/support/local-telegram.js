import { readdir } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { reset } from './sdk-db.js';
import { documents, messages } from './sdk.js';

const sdkPaths = { sdk: './sdk.js', 'sdk/db': './sdk-db.js' };
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (Object.hasOwn(sdkPaths, specifier)) {
      return { url: new URL(sdkPaths[specifier], import.meta.url).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    // Use realistic, test-only values without requiring a bot or modifying project config.
    if (url === new URL('../../tgcloud/lib/config.js', import.meta.url).href) {
      const loaded = nextLoad(url, context);
      const source = Buffer.from(loaded.source).toString()
        .replace(/(export const ADMIN_TG_ID\s*=\s*)[^;\n]+/, (_match, prefix) => prefix + '9000')
        .replace(/(export const BOT_USERNAME\s*=\s*)[^;\n]+/, '$1""')
        .replace(/(export const MINI_APP_URL\s*=\s*)[^;\n]+/, '$1"https://app9000.tgcloud.ai/"');
      return { ...loaded, source };
    }
    return nextLoad(url, context);
  },
});

const tables = Object.values(await import('../../tgcloud/schema.js')).filter((value) => value?.columns);
const directory = new URL('../../tgcloud/endpoints/', import.meta.url);
const endpoints = Object.fromEntries(await Promise.all((await readdir(directory)).filter((file) => file.endsWith('.js'))
  .map(async (file) => [file.slice(0, -3), (await import(new URL(file, directory))).default])));
export const { default: message } = await import('../../tgcloud/handlers/message.js');

export function resetTelegram() {
  reset(tables);
  messages.length = 0;
  documents.length = 0;
}

export function call(name, input = {}, id = 9000) {
  return endpoints[name](input, { initData: { user: { id, first_name: 'Tester' } } });
}

export { documents, endpoints, messages };
