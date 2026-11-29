import crypto from 'crypto';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const configuredDbPath = process.env.DATABASE_PATH?.trim() || path.join('data', 'caesar.db');
const dbPath = path.isAbsolute(configuredDbPath)
  ? configuredDbPath
  : path.resolve(process.cwd(), configuredDbPath);

const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export interface UserRow {
  id: number;
  username: string;
  full_name: string;
  phone: string;
  phone_verified: number;
  password_hash: string;
  role: 'player' | 'admin';
  mayar_coins: number;
  free_spins: number;
  is_active: number;
  last_daily_claim: string | null;
  referral_code: string;
  referred_by: number | null;
  daily_streak: number;
  last_seen_tx_id?: number;
  admin_title?: string;
  admin_permissions?: string;
  created_at: string;
}

export function generateUniqueReferralCode(): string {
  for (let i = 0; i < 16; i += 1) {
    const candidate = `CSR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const exists = db.prepare('SELECT id FROM users WHERE referral_code = ?').get(candidate);
    if (!exists) return candidate;
  }
  return `CSR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL UNIQUE,
      phone_verified INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
      mayar_coins INTEGER NOT NULL DEFAULT 0 CHECK (mayar_coins >= 0),
      free_spins INTEGER NOT NULL DEFAULT 0 CHECK (free_spins >= 0),
      is_active INTEGER NOT NULL DEFAULT 1,
      last_daily_claim TEXT,
      referral_code TEXT NOT NULL DEFAULT '',
      referred_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      daily_streak INTEGER NOT NULL DEFAULT 0,
      last_seen_tx_id INTEGER NOT NULL DEFAULT 0,
      admin_title TEXT NOT NULL DEFAULT '',
      admin_permissions TEXT NOT NULL DEFAULT 'all',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS verification_challenges (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK (purpose IN ('register', 'login')),
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      is_admin_elevated INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      spins_delta INTEGER NOT NULL DEFAULT 0,
      balance_after INTEGER NOT NULL,
      description TEXT NOT NULL,
      reference_type TEXT,
      reference_id INTEGER,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prizes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      coin_value INTEGER NOT NULL DEFAULT 0,
      category TEXT NOT NULL DEFAULT 'general',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wheel_segments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      coin_reward INTEGER NOT NULL DEFAULT 0,
      spins_reward INTEGER NOT NULL DEFAULT 0,
      weight INTEGER NOT NULL DEFAULT 10 CHECK (weight > 0),
      color TEXT NOT NULL DEFAULT '#18181D',
      image_url TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS wheel_spins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      segment_id INTEGER NOT NULL REFERENCES wheel_segments(id),
      segment_label TEXT NOT NULL,
      coins_won INTEGER NOT NULL DEFAULT 0,
      spins_won INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_draws (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      draw_type TEXT NOT NULL DEFAULT 'daily' CHECK (draw_type IN ('daily', 'additional')),
      rules TEXT NOT NULL,
      prize_title TEXT NOT NULL,
      prize_coins INTEGER NOT NULL DEFAULT 0,
      draw_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'cancelled')),
      winner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      winner_username TEXT,
      draw_seed_hash TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_draw_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      draw_id INTEGER NOT NULL REFERENCES daily_draws(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(draw_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS lotto_rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_number INTEGER NOT NULL UNIQUE,
      title TEXT NOT NULL,
      max_number INTEGER NOT NULL DEFAULT 36,
      pick_count INTEGER NOT NULL DEFAULT 6,
      jackpot_description TEXT NOT NULL,
      match6_coins INTEGER NOT NULL DEFAULT 5000,
      match5_coins INTEGER NOT NULL DEFAULT 1500,
      match4_coins INTEGER NOT NULL DEFAULT 400,
      match3_coins INTEGER NOT NULL DEFAULT 100,
      winning_numbers TEXT,
      preset_winning_numbers TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed')),
      draw_date TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lotto_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_id INTEGER NOT NULL REFERENCES lotto_rounds(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      numbers TEXT NOT NULL,
      matched_count INTEGER NOT NULL DEFAULT 0,
      coins_won INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(round_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS contests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      prize_description TEXT NOT NULL,
      prize_coins INTEGER NOT NULL DEFAULT 0,
      entry_reward_coins INTEGER NOT NULL DEFAULT 25,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
      questions_json TEXT NOT NULL DEFAULT '[]',
      winner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      winner_username TEXT,
      result_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contest_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contest_id INTEGER NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      submission_note TEXT NOT NULL DEFAULT '',
      answers_json TEXT NOT NULL DEFAULT '{}',
      auto_score INTEGER NOT NULL DEFAULT 0,
      total_gradable INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(contest_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS surveys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      questions_json TEXT NOT NULL,
      reward_coins INTEGER NOT NULL DEFAULT 40,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS survey_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      survey_id INTEGER NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answers_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(survey_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      task_code TEXT NOT NULL,
      reward_coins INTEGER NOT NULL DEFAULT 30,
      reward_spins INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS task_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(task_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS winners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_type TEXT NOT NULL,
      source_id INTEGER NOT NULL,
      source_title TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      username TEXT NOT NULL,
      prize_title TEXT NOT NULL,
      prize_type TEXT NOT NULL DEFAULT '',
      coins_awarded INTEGER NOT NULL DEFAULT 0,
      documented_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      label TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_username TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sham_cash_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_type TEXT NOT NULL CHECK (request_type IN ('buy_coins', 'withdraw_prize')),
      sham_cash_account TEXT NOT NULL,
      amount_money REAL NOT NULL CHECK (amount_money > 0),
      coins_amount INTEGER NOT NULL CHECK (coins_amount > 0),
      transfer_reference TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS store_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      prize_id INTEGER NOT NULL REFERENCES prizes(id) ON DELETE CASCADE,
      prize_title TEXT NOT NULL,
      coins_paid INTEGER NOT NULL CHECK (coins_paid > 0),
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
      status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'delivered', 'cancelled')),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      referred_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      referral_code TEXT NOT NULL,
      referrer_coins_awarded INTEGER NOT NULL DEFAULT 0,
      referrer_spins_awarded INTEGER NOT NULL DEFAULT 0,
      referred_coins_awarded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      title TEXT NOT NULL,
      reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
      reward_spins INTEGER NOT NULL DEFAULT 0 CHECK (reward_spins >= 0),
      max_uses INTEGER NOT NULL DEFAULT 100 CHECK (max_uses >= 1),
      used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promo_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promo_id INTEGER NOT NULL REFERENCES promo_codes(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      coins_awarded INTEGER NOT NULL DEFAULT 0,
      spins_awarded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(promo_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS tv_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      language TEXT NOT NULL DEFAULT 'ara',
      country TEXT NOT NULL DEFAULT '',
      logo_url TEXT NOT NULL DEFAULT '',
      stream_url TEXT NOT NULL UNIQUE,
      http_referrer TEXT NOT NULL DEFAULT '',
      http_user_agent TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tv_favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel_key TEXT NOT NULL,
      channel_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, channel_key)
    );

    CREATE TABLE IF NOT EXISTS vod_titles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title_ar TEXT NOT NULL,
      title_orig TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL CHECK (kind IN ('movie', 'series')),
      origin TEXT NOT NULL CHECK (origin IN ('arabic', 'foreign', 'dubbed')),
      origin_label TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT 'drama',
      genre_label TEXT NOT NULL DEFAULT 'دراما',
      year INTEGER NOT NULL DEFAULT 2025,
      duration_mins INTEGER NOT NULL DEFAULT 110,
      rating REAL NOT NULL DEFAULT 8.4,
      quality TEXT NOT NULL DEFAULT '1080p FHD',
      country TEXT NOT NULL DEFAULT '',
      language_label TEXT NOT NULL DEFAULT '',
      dubbing_or_sub TEXT NOT NULL DEFAULT '',
      director TEXT NOT NULL DEFAULT '',
      cast_text TEXT NOT NULL DEFAULT '',
      synopsis TEXT NOT NULL DEFAULT '',
      poster_url TEXT NOT NULL DEFAULT '',
      backdrop_url TEXT NOT NULL DEFAULT '',
      stream_url TEXT NOT NULL DEFAULT '',
      subtitle_url TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 100,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vod_episodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vod_id INTEGER NOT NULL REFERENCES vod_titles(id) ON DELETE CASCADE,
      season_number INTEGER NOT NULL DEFAULT 1,
      episode_number INTEGER NOT NULL DEFAULT 1,
      title_ar TEXT NOT NULL,
      duration_mins INTEGER NOT NULL DEFAULT 45,
      synopsis TEXT NOT NULL DEFAULT '',
      stream_url TEXT NOT NULL,
      subtitle_url TEXT NOT NULL DEFAULT '',
      thumbnail_url TEXT NOT NULL DEFAULT '',
      quality TEXT NOT NULL DEFAULT '1080p FHD',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(vod_id, season_number, episode_number)
    );

    CREATE TABLE IF NOT EXISTS vod_watchlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vod_id INTEGER NOT NULL REFERENCES vod_titles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, vod_id)
    );

    CREATE TABLE IF NOT EXISTS vod_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vod_id INTEGER NOT NULL REFERENCES vod_titles(id) ON DELETE CASCADE,
      episode_id INTEGER REFERENCES vod_episodes(id) ON DELETE SET NULL,
      season_number INTEGER NOT NULL DEFAULT 1,
      episode_number INTEGER NOT NULL DEFAULT 1,
      position_seconds INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, vod_id)
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_wheel_spins_user ON wheel_spins(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_winners_created ON winners(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_verif_phone ON verification_challenges(phone, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sham_cash_user ON sham_cash_requests(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_store_orders_user ON store_orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_promo_redemptions_user ON promo_redemptions(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_vod_titles_kind_origin ON vod_titles(kind, origin, is_active);
    CREATE INDEX IF NOT EXISTS idx_vod_episodes_vod ON vod_episodes(vod_id, season_number, episode_number);
  `);

  // Safe migration for existing databases created prior to full_name / phone_verified
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(userCols.map((c) => c.name));
  if (!colNames.has('full_name')) {
    db.exec("ALTER TABLE users ADD COLUMN full_name TEXT NOT NULL DEFAULT ''");
    db.exec("UPDATE users SET full_name = username WHERE full_name = ''");
  }
  if (!colNames.has('phone_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('referral_code')) {
    db.exec("ALTER TABLE users ADD COLUMN referral_code TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('referred_by')) {
    db.exec('ALTER TABLE users ADD COLUMN referred_by INTEGER REFERENCES users(id) ON DELETE SET NULL');
  }
  if (!colNames.has('daily_streak')) {
    db.exec('ALTER TABLE users ADD COLUMN daily_streak INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('last_seen_tx_id')) {
    db.exec('ALTER TABLE users ADD COLUMN last_seen_tx_id INTEGER NOT NULL DEFAULT 0');
    db.exec(
      'UPDATE users SET last_seen_tx_id = COALESCE((SELECT MAX(id) FROM transactions WHERE transactions.user_id = users.id), 0)'
    );
  }
  if (!colNames.has('admin_title')) {
    db.exec("ALTER TABLE users ADD COLUMN admin_title TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('admin_permissions')) {
    db.exec("ALTER TABLE users ADD COLUMN admin_permissions TEXT NOT NULL DEFAULT 'all'");
  }

  // Backfill unique referral codes for any existing users missing one
  const usersWithoutCode = db
    .prepare("SELECT id FROM users WHERE referral_code = '' OR referral_code IS NULL")
    .all() as Array<{ id: number }>;
  if (usersWithoutCode.length > 0) {
    const updateCode = db.prepare('UPDATE users SET referral_code = ? WHERE id = ?');
    for (const u of usersWithoutCode) {
      updateCode.run(generateUniqueReferralCode(), u.id);
    }
  }

  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code) WHERE referral_code != ''"
  );

  // Safe migration for contests.questions_json and contest_entries.answers_json
  const contestCols = db.prepare('PRAGMA table_info(contests)').all() as Array<{ name: string }>;
  const contestColNames = new Set(contestCols.map((c) => c.name));
  if (!contestColNames.has('questions_json')) {
    db.exec("ALTER TABLE contests ADD COLUMN questions_json TEXT NOT NULL DEFAULT '[]'");
  }

  const entryCols = db.prepare('PRAGMA table_info(contest_entries)').all() as Array<{ name: string }>;
  const entryColNames = new Set(entryCols.map((c) => c.name));
  if (!entryColNames.has('answers_json')) {
    db.exec("ALTER TABLE contest_entries ADD COLUMN answers_json TEXT NOT NULL DEFAULT '{}'");
  }
  if (!entryColNames.has('auto_score')) {
    db.exec('ALTER TABLE contest_entries ADD COLUMN auto_score INTEGER NOT NULL DEFAULT 0');
  }
  if (!entryColNames.has('total_gradable')) {
    db.exec('ALTER TABLE contest_entries ADD COLUMN total_gradable INTEGER NOT NULL DEFAULT 0');
  }

  // Safe migration for wheel_segments.image_url on existing databases
  const segCols = db.prepare('PRAGMA table_info(wheel_segments)').all() as Array<{ name: string }>;
  const segColNames = new Set(segCols.map((c) => c.name));
  if (!segColNames.has('image_url')) {
    db.exec("ALTER TABLE wheel_segments ADD COLUMN image_url TEXT NOT NULL DEFAULT ''");
  }
  db.exec(`
    UPDATE wheel_segments
    SET image_url = CASE
      WHEN coin_reward >= 500 THEN '/src/assets/images/caesar_treasure_vault_1795310463626.jpg'
      WHEN coin_reward >= 100 THEN '/src/assets/images/caesar_gold_bullion_1795310463037.jpg'
      WHEN coin_reward > 0 THEN '/src/assets/images/caesar_mayar_coin_1795309180717.jpg'
      WHEN spins_reward > 0 THEN '/src/assets/images/caesar_spin_token_1795310464011.jpg'
      ELSE '/src/assets/images/caesar_royal_trophy_1795309181123.jpg'
    END
    WHERE image_url = ''
  `);

  // Safe migration for lotto_rounds.preset_winning_numbers on existing databases
  const lottoCols = db.prepare('PRAGMA table_info(lotto_rounds)').all() as Array<{ name: string }>;
  const lottoColNames = new Set(lottoCols.map((c) => c.name));
  if (!lottoColNames.has('preset_winning_numbers')) {
    db.exec('ALTER TABLE lotto_rounds ADD COLUMN preset_winning_numbers TEXT');
  }

  // Safe migration for winners.user_id nullable and winners.prize_type
  const winnersCols = db.prepare('PRAGMA table_info(winners)').all() as Array<{
    name: string;
    notnull: number;
  }>;
  const winnerUserCol = winnersCols.find((c) => c.name === 'user_id');
  const winnerColNames = new Set(winnersCols.map((c) => c.name));
  if (winnerUserCol && winnerUserCol.notnull === 1) {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE winners_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          source_type TEXT NOT NULL,
          source_id INTEGER NOT NULL,
          source_title TEXT NOT NULL,
          user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          username TEXT NOT NULL,
          prize_title TEXT NOT NULL,
          prize_type TEXT NOT NULL DEFAULT '',
          coins_awarded INTEGER NOT NULL DEFAULT 0,
          documented_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO winners_new (id, source_type, source_id, source_title, user_id, username, prize_title, prize_type, coins_awarded, documented_by, created_at)
        SELECT id, source_type, source_id, source_title, user_id, username, prize_title, ${
          winnerColNames.has('prize_type') ? 'prize_type' : "''"
        }, coins_awarded, documented_by, created_at FROM winners;
        DROP TABLE winners;
        ALTER TABLE winners_new RENAME TO winners;
        CREATE INDEX IF NOT EXISTS idx_winners_created ON winners(created_at DESC);
      `);
    })();
  } else if (!winnerColNames.has('prize_type')) {
    db.exec("ALTER TABLE winners ADD COLUMN prize_type TEXT NOT NULL DEFAULT ''");
  }

  seedPlatformConfiguration();
}

function seedPlatformConfiguration(): void {
  const defaultSettings: Array<[string, string, string]> = [
    ['platform_name', 'قيصر', 'اسم المنصة'],
    ['currency_name', 'مايار كوينز', 'اسم العملة الافتراضية'],
    ['welcome_coins', '100', 'مكافأة الترحيب عند التسجيل (مايار كوينز)'],
    ['welcome_spins', '2', 'فرص العجلة المجانية عند التسجيل'],
    ['daily_login_coins', '50', 'مكافأة تسجيل الدخول اليومي (مايار كوينز)'],
    ['daily_login_spins', '1', 'فرص العجلة اليومية عند تسجيل الدخول'],
    ['contest_join_coins', '25', 'مكافأة المشاركة في المسابقات (مايار كوينز)'],
    ['lotto_max_number', '36', 'الحد الأقصى لأرقام لوتو قيصر'],
    ['lotto_pick_count', '6', 'عدد الأرقام المختارة في تذكرة اللوتو'],
    [
      'additional_draw_notice',
      'قد يتم إجراء سحب إضافي عند توفر شروط المشاركة المعلنة، ويُعلن عن نتيجته بشكل مستقل',
      'تنبيه السحب الإضافي الرسمي',
    ],
    [
      'platform_announcement',
      'جميع المسابقات والفرص في منصة قيصر مجانية وتعتمد على نشاطك، كما يمكنك شحن مايار كوينز وتحويل الجوائز المالية عبر محفظة شام كاش.',
      'إعلان المنصة العام',
    ],
    ['sham_cash_wallet_address', '444e0ec632fff4aa0e7a9577178b323c', 'عنوان / كود محفظة شام كاش الرسمية للاستلام'],
    ['sham_cash_wallet_name', 'محفظة قيصر الرسمية - شام كاش', 'اسم حساب محفظة شام كاش المعتمد'],
    ['coins_per_currency_unit', '100', 'عدد مايار كوينز مقابل كل 1 وحدة عملة'],
    ['sham_cash_currency_label', 'دولار ($)', 'العملة المعتمدة لتحويلات شام كاش'],
    ['min_withdraw_coins', '500', 'الحد الأدنى لسحب الجوائز المالية عبر شام كاش (كوينز)'],
    ['spin_cost_coins', '50', 'سعر شراء فرصة عجلة واحدة بالمايار كوينز داخل التطبيق'],
    ['referral_referrer_coins', '150', 'مكافأة المُحيل عند تسجيل صديق جديد (مايار كوينز)'],
    ['referral_referrer_spins', '2', 'فرص العجلة المجانية للمُحيل لكل إحالة ناجحة'],
    ['referral_referred_coins', '50', 'مكافأة ترحيبية إضافية للمسجل عبر كود إحالة (مايار كوينز)'],
    ['wheel_forced_segment_id', 'safe_pool', 'التحكم بتوقف العجلة (safe_pool / better_luck / ID الخانة المسموحة)'],
  ];

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO app_settings (key, value, label) VALUES (?, ?, ?)'
  );
  for (const [key, value, label] of defaultSettings) {
    insertSetting.run(key, value, label);
  }

  const wheelSeedFlag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'wheel_ultra_11_seeded_v1'")
    .get() as { value: string } | undefined;

  if (!wheelSeedFlag) {
    const applyUltraWheel = db.transaction(() => {
      db.prepare('UPDATE wheel_segments SET is_active = 0').run();
      const insertSeg = db.prepare(
        'INSERT INTO wheel_segments (label, coin_reward, spins_reward, weight, color, image_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
      );
      const segments: Array<[string, number, number, number, string, string, number]> = [
        ['1 دولار', 0, 0, 8, '#0D2137', '/src/assets/images/prize_one_dollar_1795324252076.jpg', 1],
        ['موتور', 0, 0, 1, '#0B1D31', '/src/assets/images/prize_part_motorcycle_1795342819757.jpg', 2],
        ['شاشة', 0, 0, 2, '#0D2137', '/src/assets/images/prize_smart_tv_1795324252109.jpg', 3],
        ['لابتوب', 0, 0, 2, '#0B1D31', '/src/assets/images/prize_laptop_1795324253324.jpg', 4],
        ['هاتف شاومي', 0, 0, 2, '#0D2137', '/src/assets/images/prize_xiaomi_phone_1795429928352.jpg', 5],
        ['1 كوينز', 1, 0, 18, '#0D2137', '/src/assets/images/prize_one_coin_1795324251749.jpg', 6],
        ['3 كوينز', 3, 0, 14, '#0B1D31', '/src/assets/images/prize_three_coins_1795324252252.jpg', 7],
        ['كرر', 0, 1, 15, '#0D2137', '/src/assets/images/prize_spin_again_1795324252172.jpg', 8],
        ['حظ أوفر', 0, 0, 18, '#0B1D31', '/src/assets/images/prize_better_luck_1795324252291.jpg', 9],
        ['109 ليرة سورية', 0, 0, 7, '#0D2137', '/src/assets/images/prize_syp_109_v2_1795324343047.jpg', 10],
        ['200 ليرة سورية', 0, 0, 5, '#0B1D31', '/src/assets/images/prize_syp_200_v3_1795324367810.jpg', 11],
        ['10 ليرة سورية', 0, 0, 10, '#0D2137', '/src/assets/images/prize_syp_10_v2_1795324343354.jpg', 12],
        ['دراجة هوائية كبيرة', 0, 0, 2, '#0B1D31', '/src/assets/images/prize_big_bicycle_1795431210564.jpg', 13],
        ['دراجة هوائية صغيرة', 0, 0, 3, '#0D2137', '/src/assets/images/prize_small_bicycle_1795431210830.jpg', 14],
        ['ساعة', 0, 0, 4, '#0B1D31', '/src/assets/images/prize_luxury_watch_1795431210936.jpg', 15],
        ['سلة غذائية', 0, 0, 4, '#0D2137', '/src/assets/images/prize_food_basket_1795431211089.jpg', 16],
        ['مروحة', 0, 0, 4, '#0B1D31', '/src/assets/images/prize_electric_fan_1795431210325.jpg', 17],
      ];
      for (const seg of segments) {
        insertSeg.run(...seg);
      }
      db.prepare(
        "INSERT OR REPLACE INTO app_settings (key, value, label) VALUES ('wheel_ultra_11_seeded_v1', '1', 'تفعيل شريط الجوائز الأفقي ذو الـ 11 جائزة فائقة الدقة')"
      ).run();
    });
    applyUltraWheel();
  }

  const safePoolFlag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'wheel_safe_pool_enforced_v1'")
    .get() as { value: string } | undefined;
  if (!safePoolFlag) {
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', 'safe_pool', 'التحكم بتوقف العجلة (safe_pool / better_luck / ID الخانة المسموحة)', datetime('now'))"
    ).run();
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label) VALUES ('wheel_safe_pool_enforced_v1', '1', 'حصر توقف العجلة على التكرار والكوينزات وحظ أوفر فقط')"
    ).run();
  }

  const xiaomiSeedFlag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'wheel_xiaomi_phone_seeded_v1'")
    .get() as { value: string } | undefined;
  if (!xiaomiSeedFlag) {
    const existingPhone = db
      .prepare("SELECT id FROM wheel_segments WHERE is_active = 1 AND (label LIKE '%هاتف%' OR label LIKE '%شاومي%' OR label LIKE '%موبايل%')")
      .get() as { id: number } | undefined;
    if (!existingPhone) {
      db.prepare(
        'INSERT INTO wheel_segments (label, coin_reward, spins_reward, weight, color, image_url, is_active, sort_order) VALUES (?, 0, 0, 2, ?, ?, 1, 12)'
      ).run('هاتف شاومي', '#0D2137', '/src/assets/images/prize_xiaomi_phone_1795429928352.jpg');
    }
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label) VALUES ('wheel_xiaomi_phone_seeded_v1', '1', 'إضافة جائزة وصورة هاتف شاومي إلى العجلة')"
    ).run();
  }

  const fiveGiftsSeedFlag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'wheel_5_new_gifts_seeded_v1'")
    .get() as { value: string } | undefined;
  if (!fiveGiftsSeedFlag) {
    const extraGifts: Array<[string, number, string, string, number]> = [
      ['دراجة هوائية كبيرة', 2, '#0B1D31', '/src/assets/images/prize_big_bicycle_1795431210564.jpg', 13],
      ['دراجة هوائية صغيرة', 3, '#0D2137', '/src/assets/images/prize_small_bicycle_1795431210830.jpg', 14],
      ['ساعة', 4, '#0B1D31', '/src/assets/images/prize_luxury_watch_1795431210936.jpg', 15],
      ['سلة غذائية', 4, '#0D2137', '/src/assets/images/prize_food_basket_1795431211089.jpg', 16],
      ['مروحة', 4, '#0B1D31', '/src/assets/images/prize_electric_fan_1795431210325.jpg', 17],
    ];
    for (const [label, weight, color, imageUrl, sortOrder] of extraGifts) {
      const exists = db
        .prepare('SELECT id FROM wheel_segments WHERE is_active = 1 AND label = ?')
        .get(label) as { id: number } | undefined;
      if (!exists) {
        db.prepare(
          'INSERT INTO wheel_segments (label, coin_reward, spins_reward, weight, color, image_url, is_active, sort_order) VALUES (?, 0, 0, ?, ?, ?, 1, ?)'
        ).run(label, weight, color, imageUrl, sortOrder);
      }
    }
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label) VALUES ('wheel_5_new_gifts_seeded_v1', '1', 'إضافة الدراجة الهوائية الكبيرة والصغيرة والساعة والسلة الغذائية والمروحة إلى العجلة')"
    ).run();
  }

  db.prepare(
    "UPDATE wheel_segments SET image_url = '/src/assets/images/prize_part_motorcycle_1795342819757.jpg' WHERE image_url = '/src/assets/images/prize_motorcycle_1795324251594.jpg'"
  ).run();

  db.prepare(
    "UPDATE app_settings SET value = '444e0ec632fff4aa0e7a9577178b323c' WHERE key = 'sham_cash_wallet_address' AND value = 'SC-CAESAR-OFFICIAL-8892'"
  ).run();

  const prizeCount = (db.prepare('SELECT COUNT(*) as c FROM prizes').get() as { c: number }).c;
  if (prizeCount === 0) {
    const insertPrize = db.prepare(
      'INSERT INTO prizes (title, description, coin_value, category) VALUES (?, ?, ?, ?)'
    );
    insertPrize.run('جائزة التاج الذهبي', 'رصيد 1,000 مايار كوينز يضاف إلى محفظة الفائز.', 1000, 'draw');
    insertPrize.run('الوسام الملكي الأسبوعي', 'رصيد 2,500 مايار كوينز و5 فرص عجلة مجانية.', 2500, 'contest');
    insertPrize.run('الجائزة الكبرى للوتو قيصر', 'رصيد 5,000 مايار كوينز لمطابقة 6 أرقام.', 5000, 'lotto');
  }

  const drawCount = (db.prepare('SELECT COUNT(*) as c FROM daily_draws').get() as { c: number }).c;
  if (drawCount === 0) {
    const today = new Date().toISOString().slice(0, 10);
    db.prepare(
      `INSERT INTO daily_draws (title, draw_type, rules, prize_title, prize_coins, draw_date, status)
       VALUES (?, 'daily', ?, ?, ?, ?, 'open')`
    ).run(
      'قرعة قيصر اليومية',
      'المشاركة مجانية لجميع الأعضاء المسجلين لمرة واحدة في كل سحب. يتم اختيار الفائز عشوائياً وبشكل موثق من قائمة المشاركين.',
      '500 مايار كوينز + وسام التميز اليومي',
      500,
      today
    );
  }

  const lottoCount = (db.prepare('SELECT COUNT(*) as c FROM lotto_rounds').get() as { c: number }).c;
  if (lottoCount === 0) {
    const nextWeek = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
    db.prepare(
      `INSERT INTO lotto_rounds (round_number, title, max_number, pick_count, jackpot_description, match6_coins, match5_coins, match4_coins, match3_coins, draw_date, status)
       VALUES (1, 'الجولة الأولى — لوتو قيصر الملكي', 36, 6, '5,000 مايار كوينز لمطابقة 6 أرقام + جوائز متدرجة لـ 3 و4 و5 أرقام', 5000, 1500, 400, 100, ?, 'open')`
    ).run(nextWeek);
  }

  const contestCount = (db.prepare('SELECT COUNT(*) as c FROM contests').get() as { c: number }).c;
  if (contestCount === 0) {
    const today = new Date().toISOString().slice(0, 10);
    const endDay = new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);
    db.prepare(
      `INSERT INTO contests (title, description, start_date, end_date, prize_description, prize_coins, entry_reward_coins, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`
    ).run(
      'مسابقة قيصر الافتتاحية للمشاركين',
      'انضم مجاناً إلى المسابقة الافتتاحية واكتب مقترحاً تطويرياً للمنصة. يحصل كل مشارك على مكافأة مايار كوينز فورية، ويُختار الفائز بالجائزة الكبرى عند الإغلاق.',
      today,
      endDay,
      '2,000 مايار كوينز للفائز الأول',
      2000,
      30
    );
  }

  const surveyCount = (db.prepare('SELECT COUNT(*) as c FROM surveys').get() as { c: number }).c;
  if (surveyCount === 0) {
    db.prepare(
      `INSERT INTO surveys (title, description, questions_json, reward_coins, is_active)
       VALUES (?, ?, ?, ?, 1)`
    ).run(
      'استبيان تفضيلات المسابقات والجوائز',
      'شاركنا رأيك في أنواع المسابقات والألعاب التي تفضلها في منصة قيصر واحصل على مكافأة مايار كوينز.',
      JSON.stringify([
        {
          id: 'q1',
          question: 'ما هي الفعالية المفضلة لديك في منصة قيصر؟',
          options: ['عجلة قيصر الملكية', 'قرعة اليوم', 'لوتو قيصر', 'المسابقات التفاعلية'],
        },
        {
          id: 'q2',
          question: 'ما توقيت السحوبات الأنسب لك؟',
          options: ['الفترة المسائية', 'منتصف اليوم', 'نهاية الأسبوع'],
        },
      ]),
      40
    );
  }

  const taskCount = (db.prepare('SELECT COUNT(*) as c FROM tasks').get() as { c: number }).c;
  if (taskCount === 0) {
    const insertTask = db.prepare(
      'INSERT INTO tasks (title, description, task_code, reward_coins, reward_spins, is_active) VALUES (?, ?, ?, ?, ?, 1)'
    );
    insertTask.run(
      'المشاركة في قرعة اليوم',
      'سجّل دخولك المجاني في قرعة اليوم المفتوحة ثم طالب بمكافأة المهمة.',
      'join_draw',
      30,
      1
    );
    insertTask.run(
      'تقديم تذكرة لوتو قيصر',
      'اختر أرقامك المجانية في جولة اللوتو الحالية ثم طالب بالمكافأة.',
      'play_lotto',
      40,
      1
    );
    insertTask.run(
      'الانضمام إلى مسابقة نشطة',
      'شارك في إحدى المسابقات المفتوحة لتعزيز رصيدك من مايار كوينز.',
      'join_contest',
      35,
      1
    );
  }

  const promoCount = (db.prepare('SELECT COUNT(*) as c FROM promo_codes').get() as { c: number }).c;
  if (promoCount === 0) {
    db.prepare(
      `INSERT OR IGNORE INTO promo_codes (code, title, reward_coins, reward_spins, max_uses, is_active)
       VALUES ('CAESAR2026', 'كود قيصر الترحيبي للأعضاء', 50, 1, 1000, 1)`
    ).run();
  }

  const tvCount = (db.prepare('SELECT COUNT(*) as c FROM tv_channels').get() as { c: number }).c;
  if (tvCount === 0) {
    const insertTv = db.prepare(
      `INSERT OR IGNORE INTO tv_channels
        (name, category, language, country, logo_url, stream_url, http_referrer, http_user_agent, is_featured, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`
    );
    const featuredChannels: Array<[string, string, string, string, string, string, string, string, number]> = [
      ['الجزيرة الإخبارية', 'news', 'ara', 'QA', 'https://i.imgur.com/7bRVpnu.png', 'https://live-hls-apps-aja-fa.getaj.net/AJA/01.m3u8', '', '', 1],
      ['الجزيرة مباشر', 'news', 'ara', 'QA', 'https://i.imgur.com/X80DQvF.png', 'https://live-hls-apps-ajm-fa.getaj.net/AJM/index.m3u8', '', '', 2],
      ['الجزيرة مباشر 24', 'news', 'ara', 'QA', 'https://i.imgur.com/LMCcIZ2.png', 'https://live-hls-apps-ajm24-fa.getaj.net/AJM24/index.m3u8', '', '', 3],
      ['العربية', 'news', 'ara', 'AE', 'https://shahid.mbc.net/mediaObject/a4c125db-ede8-4970-9eed-963948c78651?height=auto&width=512&croppingPoint=&version=1&type=png', 'https://live.alarabiya.net/alarabiapublish/alarabiya.smil/playlist.m3u8', '', '', 4],
      ['العربية برامج', 'documentary', 'ara', 'AE', 'https://i.imgur.com/Hoc3cfO.png', 'https://live.alarabiya.net/alarabiapublish/aaprograms.smil/playlist.m3u8', '', '', 5],
      ['العربية بزنس', 'business', 'ara', 'AE', 'https://shahid.mbc.net/mediaObject/73142189-aeca-4f65-8977-d769c91e2573?height=auto&width=600&croppingPoint=&version=1&type=png', 'https://live.alarabiya.net/alarabiapublish/aswaaq.smil/playlist.m3u8', '', '', 6],
      ['التلفزيون العربي', 'news', 'ara', 'QA', 'https://i.imgur.com/YMqWEe4.png', 'https://live.kwikmotion.com/alaraby1live/alaraby_abr/playlist.m3u8', '', '', 7],
      ['العربي 2', 'general', 'ara', 'QA', 'https://i.imgur.com/Gp5mNea.png', 'https://live.kwikmotion.com/alaraby2live/alaraby2.smil/playlist.m3u8', '', '', 8],
      ['تلفزيون سوريا 2', 'news', 'ara', 'SY', '', 'https://live.kwikmotion.com/syriatv02live/syriatv02.smil/playlist.m3u8', '', '', 9],
      ['أفلام (Aflam)', 'movies', 'ara', 'SA', 'https://i.imgur.com/cTLj7Yt.png', 'https://shd-amg-fast.edgenextcdn.net/tx001/playlist.m3u8', '', '', 10],
      ['عجمان TV', 'general', 'ara', 'AE', 'https://i.imgur.com/hVNIwgE.png', 'https://cdn1.logichost.in/ajmantv/live/playlist.m3u8', '', '', 11],
      ['أغاني أغاني TV', 'music', 'ara', 'LB', 'https://i.imgur.com/o6HSfNg.png', 'https://cdn.streamlane.tv/hls/aghanitv/index.m3u8', '', '', 12],
      ['دوزيم موند (2M Monde)', 'general', 'ara', 'MA', 'https://i.imgur.com/MvpntzA.png', 'https://d2qh3gh0k5vp3v.cloudfront.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-n6pess5lwbghr/2M_ES.m3u8', '', '', 13],
      ['قناة آفاق', 'general', 'ara', 'IQ', 'https://i.imgur.com/t7CaTu3.png', 'https://stream.afaq.iq/live/channel/afaqtv/playlist.m3u8', '', '', 14],
    ];
    for (const ch of featuredChannels) {
      insertTv.run(...ch);
    }
  }

  const hqTvFlag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'tv_hq_channels_seeded_v2'")
    .get() as { value: string } | undefined;
  if (!hqTvFlag) {
    const insertHqTv = db.prepare(
      `INSERT OR IGNORE INTO tv_channels
        (name, category, language, country, logo_url, stream_url, http_referrer, http_user_agent, is_featured, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`
    );
    const extraHqChannels: Array<[string, string, string, string, string, string, string, string, number]> = [
      ['سكاي نيوز عربية HD', 'news', 'ara', 'AE', 'https://i.imgur.com/8vL5v6H.png', 'https://stream.skynewsarabia.com/hls/sna_720.m3u8', '', '', 15],
      ['الحدث الإخبارية HD', 'news', 'ara', 'SA', 'https://i.imgur.com/9z4f4qL.png', 'https://av.alarabiya.net/alarabiapublish/alhadath.smil/playlist.m3u8', '', '', 16],
      ['فرانس 24 العربية HD', 'news', 'ara', 'FR', 'https://i.imgur.com/f7h3j6J.png', 'https://live.france24.com/hls/live/2037218-b/F24_AR_HI_HLS/master.m3u8', '', '', 17],
      ['دويتشه فيله العربية HD', 'documentary', 'ara', 'DE', 'https://i.imgur.com/0vX9w4C.png', 'https://dwamdstream103.akamaized.net/hls/live/2015526/dwstream103/index.m3u8', '', '', 18],
      ['الشرق للأخبار بلومبرغ HD', 'business', 'ara', 'SA', '', 'https://bcovlive-a.akamaihd.net/0b75ef0a49e24704a4ca023d3a82c2df/ap-south-1/6203311941001/playlist.m3u8', '', '', 19],
      ['دبي الرياضية HD', 'sports', 'ara', 'AE', '', 'https://dmidsa.cdn.mgmlcdn.com/dubaisports/smil:dubaisports.stream.smil/playlist.m3u8', '', '', 20],
      ['قناة دبي HD', 'general', 'ara', 'AE', '', 'https://dmithrvll.cdn.mgmlcdn.com/dubaitvht/smil:dubaitv.smil/playlist.m3u8', '', '', 21],
      ['سما دبي HD', 'entertainment', 'ara', 'AE', '', 'https://dmithrvll.cdn.mgmlcdn.com/samadubaiht/smil:samadubai.smil/playlist.m3u8', '', '', 22],
      ['روتانا سينما HD', 'movies', 'ara', 'SA', '', 'https://shd-amg-fast.edgenextcdn.net/tx002/playlist.m3u8', '', '', 23],
      ['الجزيرة الإنجليزية HD (Al Jazeera English)', 'news', 'global', 'QA', 'https://i.imgur.com/7bRVpnu.png', 'https://live-hls-web-aje.getaj.net/AJE/index.m3u8', '', '', 24],
      ['فرانس 24 الإنجليزية HD (France 24 EN)', 'news', 'global', 'FR', '', 'https://live.france24.com/hls/live/2037179-b/F24_EN_HI_HLS/master.m3u8', '', '', 25],
      ['دويتشه فيله الإنجليزية HD (DW English)', 'documentary', 'global', 'DE', '', 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8', '', '', 26],
      ['ريد بُل TV العالمية (Red Bull TV FHD)', 'sports', 'global', 'AT', '', 'https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8', '', '', 27],
      ['ناسا الفضائية (NASA TV UHD)', 'documentary', 'global', 'US', '', 'https://ntv1.akamaized.net/hls/live/2014075/NASA-NTV1-HLS/master.m3u8', '', '', 28],
    ];
    for (const ch of extraHqChannels) {
      insertHqTv.run(...ch);
    }
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label) VALUES ('tv_hq_channels_seeded_v2', '1', 'تفعيل باقة القنوات العربية والعالمية عالية الجودة HD')"
    ).run();
  }
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

export function getSettingInt(key: string, fallback: number): number {
  const raw = getSetting(key, String(fallback));
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function logAudit(params: {
  actorUserId: number | null;
  actorUsername: string;
  action: string;
  targetType?: string;
  targetId?: string | number;
  details: string;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (actor_user_id, actor_username, action, target_type, target_id, details)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    params.actorUserId,
    params.actorUsername,
    params.action,
    params.targetType ?? null,
    params.targetId !== undefined ? String(params.targetId) : null,
    params.details
  );
}
