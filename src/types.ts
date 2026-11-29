export type ScreenId =
  | 'home'
  | 'wheel'
  | 'draw'
  | 'lotto'
  | 'contests'
  | 'tv'
  | 'cinema'
  | 'cosmos'
  | 'wallet'
  | 'admin';

export interface UserProfile {
  id: number;
  username: string;
  fullName: string;
  phone: string;
  maskedPhone: string;
  phoneVerified: boolean;
  role: 'player' | 'admin';
  mayarCoins: number;
  freeSpins: number;
  isActive: boolean;
  lastDailyClaim: string | null;
  referralCode: string;
  referredBy: number | null;
  dailyStreak: number;
  adminTitle?: string;
  adminPermissions?: string;
  createdAt: string;
}

export interface OverviewData {
  stats: {
    totalPlayers: number;
    activeContests: number;
    completedDraws: number;
    totalWinners: number;
    totalCoinsInCirculation: number;
  };
  settings: {
    platformName: string;
    currencyName: string;
    dailyLoginCoins: number;
    dailyLoginSpins: number;
    contestJoinCoins: number;
    additionalDrawNotice: string;
    platformAnnouncement: string;
  };
  recentWinners: Array<{
    id: number;
    source_type: string;
    source_title: string;
    username: string;
    prize_title: string;
    prize_type?: string;
    coins_awarded: number;
    created_at: string;
  }>;
  openDraws: Array<{
    id: number;
    title: string;
    draw_type: string;
    prize_title: string;
    prize_coins: number;
    draw_date: string;
    entry_count: number;
  }>;
  activeContests: Array<{
    id: number;
    title: string;
    description: string;
    start_date: string;
    end_date: string;
    prize_description: string;
    prize_coins: number;
    entry_reward_coins: number;
    participant_count: number;
  }>;
  openLotto: {
    id: number;
    round_number: number;
    title: string;
    max_number: number;
    pick_count: number;
    jackpot_description: string;
    draw_date: string | null;
    ticket_count: number;
  } | null;
  weeklyLeaderboard: Array<{
    username: string;
    earnedCoins: number;
    txCount: number;
  }>;
  todayUtc: string;
}

export interface WheelSegment {
  id: number;
  label: string;
  coin_reward: number;
  spins_reward: number;
  weight: number;
  color: string;
  image_url?: string;
  is_active: number;
  sort_order: number;
}

export interface WheelSpinRow {
  id: number;
  segment_label: string;
  coins_won: number;
  spins_won: number;
  created_at: string;
}

export interface DailyDraw {
  id: number;
  title: string;
  draw_type: 'daily' | 'additional';
  rules: string;
  prize_title: string;
  prize_coins: number;
  draw_date: string;
  status: 'open' | 'completed' | 'cancelled';
  winner_user_id: number | null;
  winner_username: string | null;
  draw_seed_hash: string | null;
  completed_at: string | null;
  entry_count: number;
  hasEntered: boolean;
}

export interface LottoRound {
  id: number;
  round_number: number;
  title: string;
  max_number: number;
  pick_count: number;
  jackpot_description: string;
  match6_coins: number;
  match5_coins: number;
  match4_coins: number;
  match3_coins: number;
  winningNumbers: number[] | null;
  status: 'open' | 'completed';
  draw_date: string | null;
  completed_at: string | null;
  ticket_count: number;
  myTicket: {
    numbers: number[];
    matched_count: number;
    coins_won: number;
  } | null;
}

export interface ContestQuestion {
  id: string;
  questionText: string;
  questionType: 'mcq' | 'short_answer' | 'riddle';
  difficulty: 'easy' | 'medium' | 'hard';
  options: string[];
  correctAnswer?: string;
  explanation?: string;
}

export interface ContestItem {
  id: number;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  prize_description: string;
  prize_coins: number;
  entry_reward_coins: number;
  status: 'active' | 'closed';
  winner_user_id: number | null;
  winner_username: string | null;
  result_notes: string | null;
  participant_count: number;
  hasJoined: boolean;
  questions?: ContestQuestion[];
  myEntry?: {
    answers: Record<string, string>;
    autoScore: number;
    totalGradable: number;
  } | null;
  created_at: string;
}

export interface SurveyItem {
  id: number;
  title: string;
  description: string;
  questions: Array<{
    id: string;
    question: string;
    options: string[];
  }>;
  rewardCoins: number;
  alreadySubmitted: boolean;
}

export interface TaskItem {
  id: number;
  title: string;
  description: string;
  taskCode: string;
  rewardCoins: number;
  rewardSpins: number;
  alreadyClaimed: boolean;
  eligible: boolean;
}

export interface WalletHistory {
  transactions: Array<{
    id: number;
    type: string;
    amount: number;
    spins_delta: number;
    balance_after: number;
    description: string;
    created_at: string;
  }>;
  wheelSpins: WheelSpinRow[];
  drawEntries: Array<{
    id: number;
    created_at: string;
    title: string;
    draw_type: string;
    draw_date: string;
    status: string;
    prize_title: string;
    winner_user_id: number | null;
  }>;
  lottoTickets: Array<{
    id: number;
    round_number: number;
    title: string;
    numbers: string;
    winning_numbers: string | null;
    matched_count: number;
    coins_won: number;
    status: string;
    created_at: string;
  }>;
  contestEntries: Array<{
    id: number;
    title: string;
    status: string;
    prize_description: string;
    winner_user_id: number | null;
    created_at: string;
  }>;
  wonPrizes: Array<{
    id: number;
    source_type: string;
    source_title: string;
    prize_title: string;
    coins_awarded: number;
    created_at: string;
  }>;
  analytics: {
    totalEarnedCoins: number;
    monthlyCoins: Array<{
      month: string;
      earned: number;
      deducted: number;
      txCount: number;
    }>;
    coinsBySource: Array<{
      source: string;
      label: string;
      coins: number;
      count: number;
    }>;
    monthlyParticipations: Array<{
      month: string;
      wheel: number;
      draws: number;
      lotto: number;
      contests: number;
      total: number;
    }>;
    daily7DaysCoins: Array<{
      date: string;
      earned: number;
      spent: number;
      net: number;
      closingBalance: number;
      txCount: number;
    }>;
  };
}

export interface ShamCashConfig {
  walletAddress: string;
  walletName: string;
  coinsPerUnit: number;
  currencyLabel: string;
  minWithdrawCoins: number;
}

export interface ShamCashRequestItem {
  id: number;
  user_id: number;
  username?: string;
  full_name?: string;
  phone?: string;
  request_type: 'buy_coins' | 'withdraw_prize';
  sham_cash_account: string;
  amount_money: number;
  coins_amount: number;
  transfer_reference: string;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: string;
}

export interface StoreItem {
  id: number;
  title: string;
  description: string;
  coin_value: number;
  category: string;
}

export interface StoreOrder {
  id: number;
  user_id: number;
  prize_id: number;
  prize_title: string;
  coins_paid: number;
  quantity: number;
  status: 'completed' | 'delivered' | 'cancelled';
  note: string;
  created_at: string;
}

export interface ReferralDashboardData {
  referralCode: string;
  rewards: {
    referrerCoins: number;
    referrerSpins: number;
    referredCoins: number;
  };
  stats: {
    totalInvited: number;
    totalCoinsEarned: number;
    totalSpinsEarned: number;
  };
  referrals: Array<{
    id: number;
    referred_username: string;
    referrer_coins_awarded: number;
    referrer_spins_awarded: number;
    referred_coins_awarded: number;
    created_at: string;
  }>;
}

export interface CoinNotificationItem {
  id: number;
  type: string;
  category: 'win' | 'gift' | 'recharge' | 'spend';
  amount: number;
  spinsDelta: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
  isUnread: boolean;
}

export interface CoinNotificationsResponse {
  user: UserProfile;
  lastSeenTxId: number;
  unreadCount: number;
  notifications: CoinNotificationItem[];
}

export interface TvChannelItem {
  id: string;
  dbId?: number;
  name: string;
  category: string;
  categoryLabel: string;
  language: 'ara' | 'global';
  country: string;
  quality: string;
  logoUrl: string;
  streamUrl: string;
  requiresProxy: boolean;
  isFeatured: boolean;
  isCustom: boolean;
}

export interface TvCategoryItem {
  key: string;
  label: string;
}

export type VodKind = 'movie' | 'series';
export type VodOrigin = 'arabic' | 'foreign' | 'dubbed';

export interface VodEpisodeItem {
  id: number;
  vodId: number;
  seasonNumber: number;
  episodeNumber: number;
  titleAr: string;
  durationMins: number;
  synopsis: string;
  streamUrl: string;
  subtitleUrl: string;
  thumbnailUrl: string;
  quality: string;
}

export interface VodTitleItem {
  id: number;
  slug: string;
  titleAr: string;
  titleOrig: string;
  kind: VodKind;
  origin: VodOrigin;
  originLabel: string;
  genre: string;
  genreLabel: string;
  year: number;
  durationMins: number;
  rating: number;
  quality: string;
  country: string;
  languageLabel: string;
  dubbingOrSub: string;
  director: string;
  castText: string;
  synopsis: string;
  posterUrl: string;
  backdropUrl: string;
  streamUrl: string;
  subtitleUrl: string;
  isFeatured: boolean;
  viewsCount: number;
  seasonsCount?: number;
  episodesCount?: number;
  episodes?: VodEpisodeItem[];
}

export interface VodProgressItem {
  vodId: number;
  episodeId: number | null;
  seasonNumber: number;
  episodeNumber: number;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
}

