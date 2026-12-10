import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { CLUB_PRESETS, DEFAULT_BAG } from '../bag/clubs';

// Each entry upgrades the schema by one version (tracked in PRAGMA user_version).
// Never edit a migration that has shipped; append a new one instead.
const MIGRATIONS: (string | ((db: SQLiteDatabase) => void))[] = [
  // 1: rounds and per-hole scores (phase 2)
  `
  CREATE TABLE rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_slug TEXT NOT NULL,
    started_at INTEGER NOT NULL,   -- ms since epoch
    finished_at INTEGER,           -- NULL while the round is in progress
    notes TEXT
  );
  CREATE INDEX rounds_course ON rounds(course_slug, finished_at);

  CREATE TABLE hole_scores (
    round_id INTEGER NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
    hole_number INTEGER NOT NULL,
    strokes INTEGER NOT NULL,      -- total, including putts and penalty strokes
    putts INTEGER,                 -- NULL = not recorded
    penalties INTEGER NOT NULL DEFAULT 0,
    fairway TEXT,                  -- 'hit' | 'left' | 'right' | NULL
    PRIMARY KEY (round_id, hole_number)
  );
  `,

  // 2: the bag (phase 3), seeded with a typical 14-club set
  (db) => {
    db.execSync(`
      CREATE TABLE clubs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,          -- driver | wood | hybrid | iron | wedge | putter
        loft REAL,                   -- degrees, optional
        active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL
      );
    `);
    DEFAULT_BAG.forEach((name, i) => {
      const p = CLUB_PRESETS.find((c) => c.name === name)!;
      db.runSync('INSERT INTO clubs (name, type, loft, active, sort_order) VALUES (?, ?, ?, 1, ?)', p.name, p.type, p.loft, i);
    });
  },
];

let db: SQLiteDatabase | null = null;

export function getDb(): SQLiteDatabase {
  if (db) return db;
  db = openDatabaseSync('golf.db');
  db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  const from = row?.user_version ?? 0;
  for (let v = from; v < MIGRATIONS.length; v++) {
    db.withTransactionSync(() => {
      const m = MIGRATIONS[v];
      if (typeof m === 'string') db!.execSync(m);
      else m(db!);
      db!.execSync(`PRAGMA user_version = ${v + 1}`);
    });
  }
  return db;
}
