import { query } from "../config/db.js";

const snake = (name) => (name === "_id" ? "id" : name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
const quote = (name) => `"${snake(name)}"`;

/** Conditions other than "equals". Plain values, including anything a visitor sends, are only ever compared. */
class Condition {
  constructor(toSql, value) {
    this.toSql = toSql;
    this.value = value;
  }
}
export const gte = (value) => new Condition((col, p) => `${col} >= ${p}`, value);
export const between = (from, to) => new Condition((col, a, b) => `${col} >= ${a} and ${col} <= ${b}`, [from, to]);
export const oneOf = (values) => new Condition((col, p) => `${col} = any(${p})`, [values]);
export const not = (value) =>
  value === null
    ? new Condition((col) => `${col} is not null`, [])
    : new Condition((col, p) => `${col} is distinct from ${p}`, value);

/**
 * A small set of queries for one table in the "coterie" schema.
 * Code uses the same names as the apps (_id, tableNumber); the database uses id, table_number.
 *
 * columns: every column except the id. Anything else sent to create/update is ignored.
 * json:    columns holding JSON.
 * hidden:  columns left out of results unless asked for with { withHidden: true }.
 */
export function defineTable(name, { columns, json = [], hidden = [] }) {
  const table = `coterie.${name}`;
  const known = new Set(["_id", ...columns]);
  const select = (withHidden) =>
    [...known].filter((c) => withHidden || !hidden.includes(c)).map((c) => `${quote(c)} as "${c}"`).join(", ");
  const toParam = (column, value) => (json.includes(column) && value !== null ? JSON.stringify(value) : value);

  function whereSql(where, params) {
    const parts = Object.entries(where).map(([column, value]) => {
      if (!known.has(column)) throw new Error(`Unknown column ${name}.${column}`);
      if (value === undefined) throw new Error(`Missing value for ${column}`);
      if (value === null) return `${quote(column)} is null`;
      const isCondition = value instanceof Condition;
      const values = isCondition ? [value.value].flat(1) : [value];
      const marks = values.map((v) => `$${params.push(v)}`);
      return isCondition ? value.toSql(quote(column), ...marks) : `${quote(column)} = ${marks[0]}`;
    });
    return parts.length ? ` where ${parts.join(" and ")}` : "";
  }

  const usable = (values) =>
    Object.entries(values).filter(([column, value]) => known.has(column) && value !== undefined);

  const api = {
    /** orderBy is written by us in code, never taken from a request. */
    async find(where = {}, { orderBy, limit, withHidden = false } = {}) {
      const params = [];
      const sql = `select ${select(withHidden)} from ${table}${whereSql(where, params)}` +
        (orderBy ? ` order by ${orderBy}` : "") + (limit ? ` limit ${Number(limit)}` : "");
      return (await query(sql, params)).rows;
    },
    async findOne(where, options = {}) {
      return (await api.find(where, { ...options, limit: 1 }))[0] ?? null;
    },
    findById: (id, options) => api.findOne({ _id: String(id ?? "") }, options),
    async count(where = {}) {
      const params = [];
      return (await query(`select count(*) from ${table}${whereSql(where, params)}`, params)).rows[0].count;
    },
    /** Returns the new row, or null when skipDuplicate is set and the row already exists. */
    async create(values, { skipDuplicate = false } = {}) {
      const entries = usable(values);
      const params = entries.map(([column, value]) => toParam(column, value));
      const sql = `insert into ${table} (${entries.map(([c]) => quote(c)).join(", ")})` +
        ` values (${params.map((_, i) => `$${i + 1}`).join(", ")})` +
        (skipDuplicate ? " on conflict do nothing" : "") + ` returning ${select(false)}`;
      return (await query(sql, params)).rows[0] ?? null;
    },
    /** Returns the changed rows. */
    async update(where, values) {
      const entries = usable(values).filter(([column]) => column !== "_id");
      if (!entries.length) return api.find(where);
      const params = entries.map(([column, value]) => toParam(column, value));
      const set = entries.map(([column], i) => `${quote(column)} = $${i + 1}`).join(", ");
      const sql = `update ${table} set ${set}${whereSql(where, params)} returning ${select(false)}`;
      return (await query(sql, params)).rows;
    },
    async updateById(id, values) {
      return (await api.update({ _id: String(id ?? "") }, values))[0] ?? null;
    },
    /** Returns the deleted rows. */
    async remove(where) {
      const params = [];
      return (await query(`delete from ${table}${whereSql(where, params)} returning ${select(false)}`, params)).rows;
    },
    async removeById(id) {
      return (await api.remove({ _id: String(id ?? "") }))[0] ?? null;
    },
  };
  return api;
}
