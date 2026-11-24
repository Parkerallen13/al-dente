// One record per account, kept together in a JSON file under data/ and keyed by
// username: each account's profile (profiles.json) and social side
// (social-accounts.json). Without accounts (on your own computer) these files aren't
// used; profile.json and social.json hold the one kitchen's. Writes use the same
// temp-file-and-rename approach as storage.js.
import fs from "node:fs/promises";
import path from "node:path";

// DATA_DIR points at the mounted disk in production (see fly.toml).
const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");

export function accountFile(name) {
  const file = path.join(DATA_DIR, name);
  let loading = null;
  let writeQueue = Promise.resolve();

  const all = () =>
    (loading ??= fs.readFile(file, "utf8").then(JSON.parse, (err) => {
      if (err.code === "ENOENT") return {};
      loading = null;
      throw err;
    }));

  return {
    // The account's record, started from fresh() the first time. Change it in place,
    // then call save().
    async record(username, fresh) {
      const db = await all();
      if (!Object.hasOwn(db, username)) db[username] = fresh();
      return db[username];
    },
    async save() {
      const db = await all();
      writeQueue = writeQueue.then(async () => {
        await fs.mkdir(DATA_DIR, { recursive: true });
        const tmp = `${file}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(db, null, 2));
        await fs.rename(tmp, file);
      });
      return writeQueue;
    },
  };
}
