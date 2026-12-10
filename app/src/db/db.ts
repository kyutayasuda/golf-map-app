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

  // 3: shots (phase 4). Distance and offline are computed from the points, not stored.
  `
  CREATE TABLE shots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
    hole_number INTEGER NOT NULL,
    seq INTEGER NOT NULL,          -- 1, 2, 3… in play order on the hole
    club_id INTEGER REFERENCES clubs(id) ON DELETE SET NULL,
    start_lat REAL NOT NULL,
    start_lon REAL NOT NULL,
    start_accuracy_m REAL,         -- NULL when not from GPS (test position / tee)
    start_lie TEXT NOT NULL,       -- tee | fairway | rough | bunker | green | water
    end_lat REAL,                  -- NULL while the shot is open, or for OB / lost
    end_lon REAL,
    end_accuracy_m REAL,
    end_lie TEXT,
    target_lat REAL NOT NULL,      -- where the golfer was aiming (green centre by default)
    target_lon REAL NOT NULL,
    result TEXT NOT NULL DEFAULT 'normal',  -- normal | penalty | ob | lost
    created_at INTEGER NOT NULL
  );
  CREATE INDEX shots_round_hole ON shots(round_id, hole_number, seq);
  CREATE INDEX shots_club ON shots(club_id);
  `,

  // 4: where each shot point came from (gps | test | tee | edited | estimated), so analysis can skip
  // test shots. Shots recorded before this have no record; ones without GPS accuracy can only have
  // come from a test position or the tee fallback, so they're marked 'test'.
  `
  ALTER TABLE shots ADD COLUMN start_source TEXT NOT NULL DEFAULT 'gps';
  ALTER TABLE shots ADD COLUMN end_source TEXT;
  UPDATE shots SET start_source = 'test' WHERE start_accuracy_m IS NULL;
  UPDATE shots SET end_source = CASE WHEN end_accuracy_m IS NULL THEN 'test' ELSE 'gps' END WHERE end_lat IS NOT NULL;
  `,

  // 5: lie picked by hand (surface incl. deep rough, slopes), shot shape, and how the aim was set.
  `
  ALTER TABLE shots ADD COLUMN start_lie_manual INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE shots ADD COLUMN start_slope TEXT;       -- level | uphill | downhill | NULL (not recorded)
  ALTER TABLE shots ADD COLUMN start_side_slope TEXT;  -- level | ball_above | ball_below | NULL
  ALTER TABLE shots ADD COLUMN shape TEXT;             -- hook | draw | straight | fade | slice | NULL
  ALTER TABLE shots ADD COLUMN target_source TEXT NOT NULL DEFAULT 'green';  -- green | fairway | tapped | edited
  `,

  // 6: the shape the golfer planned to hit (compare with shape, what actually happened)
  `
  ALTER TABLE shots ADD COLUMN intended_shape TEXT;    -- hook | draw | straight | fade | slice | NULL
  `,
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
