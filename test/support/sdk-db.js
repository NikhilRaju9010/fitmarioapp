import { DatabaseSync } from 'node:sqlite';

let connection;
const quote = (identifier) => '"' + String(identifier).replaceAll('"', '""') + '"';

export function reset(tables) {
  connection?.close();
  connection = new DatabaseSync(':memory:');
  for (const { tableName, columns } of tables) {
    const definitions = Object.values(columns).map((column) => {
      const flags = [...column.flags];
      if (column.defaultValue !== undefined) {
        const value = column.defaultValue;
        const literal = value?.text ?? (typeof value === 'string' ? "'" + value.replaceAll("'", "''") + "'" : Number(value));
        flags.push('DEFAULT ' + literal);
      }
      return [quote(column.name), column.type, ...flags].join(' ');
    });
    connection.exec('CREATE TABLE ' + quote(tableName) + ' (' + definitions.join(', ') + ')');
  }
}
function column(type, name) {
  return {
    type, name, flags: [],
    primaryKey({ autoIncrement = false } = {}) {
      this.flags.push('PRIMARY KEY' + (autoIncrement ? ' AUTOINCREMENT' : ''));
      return this;
    },
    notNull() {
      this.flags.push('NOT NULL');
      return this;
    },
    unique() {
      this.flags.push('UNIQUE');
      return this;
    },
    default(value) {
      this.defaultValue = value;
      return this;
    },
  };
}
export const integer = (name) => column('INTEGER', name);
export const text = (name) => column('TEXT', name);
export const boolean = integer;

export function table(name, columns, configure) {
  const refs = Object.fromEntries(Object.entries(columns).map(([key, value]) =>
    [key, { identifier: quote(name) + '.' + quote(value.name) }]));
  configure?.(refs);
  return { identifier: quote(name), tableName: name, columns, ...refs };
}
export const index = () => ({ on: () => ({}) });

export function sql(parts, ...values) {
  let text = parts[0];
  const args = [];
  for (const [index, value] of values.entries()) {
    if (value?.identifier) text += value.identifier;
    else if (Array.isArray(value?.args)) {
      text += value.text;
      args.push(...value.args);
    } else {
      text += '?';
      args.push(value instanceof Date ? Math.floor(value.valueOf() / 1000) : typeof value === 'boolean' ? Number(value) : value);
    }
    text += parts[index + 1];
  }
  return { text, args };
}
function prepare(query, parameters) {
  return typeof query === 'string'
    ? [connection.prepare(query), parameters ? [parameters] : []]
    : [connection.prepare(query.text), query.args];
}

export const db = {
  async all(query, parameters) {
    const [statement, args] = prepare(query, parameters);
    return statement.all(...args).map((row) => ({ ...row }));
  },
  async get(query, parameters) {
    const [statement, args] = prepare(query, parameters);
    const row = statement.get(...args);
    return row ? { ...row } : null;
  },
  async run(query, parameters) {
    const [statement, args] = prepare(query, parameters);
    if (/\bRETURNING\b/i.test(statement.sourceSQL)) {
      const rows = statement.all(...args).map((row) => ({ ...row }));
      return { rows, rowsAffected: rows.length };
    }
    const { changes, lastInsertRowid } = statement.run(...args);
    return { rows: [], rowsAffected: Number(changes), lastInsertRowid: Number(lastInsertRowid) };
  },
};
