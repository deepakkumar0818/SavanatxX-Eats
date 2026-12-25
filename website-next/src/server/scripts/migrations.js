import fs from "fs";

const folder = new URL("../db/migrations/", import.meta.url);

/** Every migration in order, or their rollbacks in the opposite order. `from` leaves out the ones before it. */
export function readMigrations({ rollback = false, from = "" } = {}) {
  const names = fs.readdirSync(folder).filter((name) => name.endsWith(".sql") && name.endsWith(".rollback.sql") === rollback && name >= from).sort();
  if (rollback) names.reverse();
  return names.map((name) => ({ name, // all of them run in one transaction, so a file must not end it
    sql: fs.readFileSync(new URL(name, folder), "utf8").replace(/^(begin|commit);\r?\n?/gm, "") }));
}
