import React, { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Film,
  Gift,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Shuffle,
  Sliders,
  Trash2,
  Trophy,
  Tv,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiDownload, apiRequest, setAuthToken } from '../api';
import type { ContestQuestion, ShamCashRequestItem, UserProfile } from '../types';
import { AiContestStudio } from './AiContestStudio';
import { UfoSaucerIcon } from './UfoMotif';

async function compressPrizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('صيغة الصورة غير صالحة.'));
      img.onload = () => {
        const maxW = 480;
        const maxH = 360;
        const scale = Math.min(maxW / (img.width || maxW), maxH / (img.height || maxH), 1);
        const w = Math.max(1, Math.round((img.width || maxW) * scale));
        const h = Math.max(1, Math.round((img.height || maxH) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة في المتصفح.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const WHEEL_IMAGE_OPTIONS = [
  {
    value: '/src/assets/images/prize_one_dollar_1795324252076.jpg',
    label: '1 دولار أمريكي (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_part_motorcycle_1795342819757.jpg',
    label: 'موتور بارت مستعمل (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_smart_tv_1795324252109.jpg',
    label: 'شاشة ذكية 4K (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_laptop_1795324253324.jpg',
    label: 'لابتوب احترافي (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_xiaomi_phone_1795429928352.jpg',
    label: 'هاتف شاومي (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_big_bicycle_1795431210564.jpg',
    label: 'دراجة هوائية كبيرة (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_small_bicycle_1795431210830.jpg',
    label: 'دراجة هوائية صغيرة (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_luxury_watch_1795431210936.jpg',
    label: 'ساعة فاخرة (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_food_basket_1795431211089.jpg',
    label: 'سلة غذائية (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_electric_fan_1795431210325.jpg',
    label: 'مروحة كهربائية (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_one_coin_1795324251749.jpg',
    label: '1 كوينز (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_three_coins_1795324252252.jpg',
    label: '3 كوينز (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_spin_again_1795324252172.jpg',
    label: 'كرر المحاولة (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_better_luck_1795324252291.jpg',
    label: 'حظ أوفر (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_syp_109_v2_1795324343047.jpg',
    label: '109 ليرة سورية (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_syp_200_v3_1795324367810.jpg',
    label: '200 ليرة سورية (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/prize_syp_10_v2_1795324343354.jpg',
    label: '10 ليرة سورية (فائقة الدقة)',
  },
  {
    value: '/src/assets/images/ufo_prize_capsule_1795323639990.jpg',
    label: 'كبسولة UFO السماوية',
  },
];

const PRIZE_TYPE_OPTIONS = [
  { value: 'نقدية / مالية', label: 'نقدية / مالية (دولار · ليرة · شام كاش)' },
  { value: 'مايار كوينز', label: 'مايار كوينز' },
  { value: 'إلكترونيات وهواتف', label: 'إلكترونيات وهواتف وشاشات' },
  { value: 'دراجات ومركبات', label: 'دراجات ومركبات' },
  { value: 'أجهزة منزلية', label: 'أجهزة منزلية' },
  { value: 'سلة غذائية', label: 'سلة غذائية ومواد' },
  { value: 'ساعات وإكسسوارات', label: 'ساعات وإكسسوارات' },
  { value: 'قسيمة شراء', label: 'بطاقة أو قسيمة شراء' },
  { value: 'هدية عينية', label: 'هدية عينية' },
  { value: 'عامة', label: 'عامة' },
] as const;

function resolvePrizeTypeLabel(raw: string | undefined | null): string {
  const clean = (raw || '').trim();
  if (!clean || clean === 'general') return 'عامة';
  return clean;
}

interface AdminConsoleScreenProps {
  user: UserProfile | null;
  isAdminElevated: boolean;
  onAuthenticated: (user: UserProfile, isAdminElevated: boolean) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshGlobal: () => Promise<void>;
}

interface AdminDashboardPayload {
  stats: {
    totalPlayers: number;
    activePlayers: number;
    totalCoins: number;
    totalFreeSpins: number;
    totalWheelSpins: number;
    totalDrawEntries: number;
    totalLottoTickets: number;
    totalContests: number;
    totalWinners: number;
    totalReferrals: number;
  };
  players: Array<{
    id: number;
    username: string;
    full_name?: string;
    phone: string;
    role: 'player' | 'admin';
    admin_title?: string;
    admin_permissions?: string;
    mayar_coins: number;
    free_spins: number;
    is_active: number;
    created_at: string;
  }>;
  wheelSegments: Array<{
    id: number;
    label: string;
    coin_reward: number;
    spins_reward: number;
    weight: number;
    color: string;
    image_url?: string;
    is_active: number;
  }>;
  wheelControlMode: string;
  wheelCustomModes?: Array<{
    id: string;
    name: string;
    segmentIds: number[];
  }>;
  draws: Array<{
    id: number;
    title: string;
    draw_type: 'daily' | 'additional';
    prize_title: string;
    prize_coins: number;
    draw_date: string;
    status: string;
    winner_username: string | null;
    draw_seed_hash: string | null;
    entry_count: number;
  }>;
  lottoRounds: Array<{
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
    draw_date: string | null;
    status: string;
    winning_numbers: string | null;
    presetWinningNumbers: number[] | null;
    ticket_count: number;
  }>;
  contests: Array<{
    id: number;
    title: string;
    start_date: string;
    end_date: string;
    prize_description: string;
    prize_coins: number;
    entry_reward_coins: number;
    status: string;
    winner_username: string | null;
    participant_count: number;
    questions?: ContestQuestion[];
    participants: Array<{
      user_id: number;
      username: string;
      submission_note: string;
      answers?: Record<string, string>;
      auto_score?: number;
      total_gradable?: number;
    }>;
  }>;
  prizes: Array<{
    id: number;
    title: string;
    description: string;
    coin_value: number;
    category: string;
  }>;
  surveys: Array<{
    id: number;
    title: string;
    reward_coins: number;
    is_active: number;
  }>;
  tasks: Array<{
    id: number;
    title: string;
    task_code: string;
    reward_coins: number;
    reward_spins: number;
    is_active: number;
  }>;
  promoCodes?: Array<{
    id: number;
    code: string;
    title: string;
    reward_coins: number;
    reward_spins: number;
    max_uses: number;
    used_count: number;
    expires_at: string | null;
    is_active: number;
  }>;
  tvChannels?: Array<{
    id: number;
    name: string;
    category: string;
    language: string;
    country: string;
    logo_url: string;
    stream_url: string;
    is_featured: number;
    is_active: number;
  }>;
  vodTitles?: Array<{
    id: number;
    title_ar: string;
    kind: string;
    origin: string;
    origin_label: string;
    genre_label: string;
    year: number;
    quality: string;
    stream_url: string;
  }>;
  settings: Array<{
    key: string;
    value: string;
    label: string;
  }>;
  auditLogs: Array<{
    id: number;
    actor_username: string;
    action: string;
    details: string;
    created_at: string;
  }>;
  winners: Array<{
    id: number;
    user_id?: number | null;
    source_title: string;
    username: string;
    prize_title: string;
    prize_type?: string;
    coins_awarded: number;
    created_at: string;
  }>;
  shamCashRequests: ShamCashRequestItem[];
  recentReferrals: Array<{
    id: number;
    referral_code: string;
    referrer_coins_awarded: number;
    referrer_spins_awarded: number;
    referred_coins_awarded: number;
    created_at: string;
    referrer_username: string;
    referred_username: string;
  }>;
}

export function AdminConsoleScreen({
  user,
  isAdminElevated,
  onAuthenticated,
  onOpenAuth,
  onRefreshGlobal,
}: AdminConsoleScreenProps) {
  const [bootstrapStatus, setBootstrapStatus] = useState<{
    needsBootstrap: boolean;
    envPasscodeConfigured: boolean;
    hasAdminUser: boolean;
  } | null>(null);
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'players' | 'shamcash' | 'supervisors' | 'games' | 'lotto' | 'contests' | 'settings' | 'reports'
  >('overview');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // First-run bootstrap state
  const [bootUsername, setBootUsername] = useState('');
  const [bootPhone, setBootPhone] = useState('');
  const [bootPassword, setBootPassword] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');

  // Player adjustment modal/inline state
  const [playerQuery, setPlayerQuery] = useState('');
  const [adjustTargetId, setAdjustTargetId] = useState<number | null>(null);
  const [coinsDelta, setCoinsDelta] = useState('0');
  const [spinsDelta, setSpinsDelta] = useState('0');
  const [adjustReason, setAdjustReason] = useState('');

  // Sham Cash Admin review inputs
  const [shamAdminNote, setShamAdminNote] = useState<Record<number, string>>({});
  const [shamOverrideCoins, setShamOverrideCoins] = useState<Record<number, string>>({});

  // Forms state
  const [segLabel, setSegLabel] = useState('');
  const [segCoins, setSegCoins] = useState('0');
  const [segSpins, setSegSpins] = useState('0');
  const [segWeight, setSegWeight] = useState('3');
  const [segImageUrl, setSegImageUrl] = useState(WHEEL_IMAGE_OPTIONS[0].value);
  const [segActivateStop, setSegActivateStop] = useState(false);

  // Wheel segment inline edit state
  const [editingSegId, setEditingSegId] = useState<number | null>(null);
  const [editSegLabel, setEditSegLabel] = useState('');
  const [editSegCoins, setEditSegCoins] = useState('0');
  const [editSegSpins, setEditSegSpins] = useState('0');
  const [editSegWeight, setEditSegWeight] = useState('10');
  const [editSegImageUrl, setEditSegImageUrl] = useState(WHEEL_IMAGE_OPTIONS[0].value);
  const [editSegActive, setEditSegActive] = useState(true);

  // Custom wheel stop mode builder state
  const [showModeBuilder, setShowModeBuilder] = useState(false);
  const [editingModeId, setEditingModeId] = useState<string | null>(null);
  const [customModeName, setCustomModeName] = useState('');
  const [customModeSegIds, setCustomModeSegIds] = useState<number[]>([]);
  const [customModeActivateNow, setCustomModeActivateNow] = useState(true);

  const [drawTitle, setDrawTitle] = useState('');
  const [drawType, setDrawType] = useState<'daily' | 'additional'>('daily');
  const [drawPrize, setDrawPrize] = useState('');
  const [drawCoins, setDrawCoins] = useState('500');
  const [drawRules, setDrawRules] = useState('المشاركة مجانية لمرة واحدة لكل عضو مسجل.');

  const [lottoTitle, setLottoTitle] = useState('');
  const [lottoDesc, setLottoDesc] = useState('جوائز متدرجة لمطابقة 3 إلى 6 أرقام');
  const [lottoPresetDrafts, setLottoPresetDrafts] = useState<Record<number, number[]>>({});
  const [lottoManualInput, setLottoManualInput] = useState<Record<number, string>>({});

  // Caesar TV channel management state
  const [tvName, setTvName] = useState('');
  const [tvCategory, setTvCategory] = useState('news');
  const [tvStreamUrl, setTvStreamUrl] = useState('');
  const [tvLogoUrl, setTvLogoUrl] = useState('');
  const [tvFeatured, setTvFeatured] = useState(true);

  // Caesar VOD Movies & Series management state
  const [vodTitleAr, setVodTitleAr] = useState('');
  const [vodKind, setVodKind] = useState<'movie' | 'series'>('movie');
  const [vodOrigin, setVodOrigin] = useState<'arabic' | 'foreign' | 'dubbed'>('arabic');
  const [vodGenre, setVodGenre] = useState('drama');
  const [vodQuality, setVodQuality] = useState('1080p FHD');
  const [vodStreamUrl, setVodStreamUrl] = useState('');
  const [vodSynopsis, setVodSynopsis] = useState('');

  const [contestTitle, setContestTitle] = useState('');
  const [contestDesc, setContestDesc] = useState('');
  const [contestStart, setContestStart] = useState(new Date().toISOString().slice(0, 10));
  const [contestEnd, setContestEnd] = useState(
    new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10)
  );
  const [contestPrizeDesc, setContestPrizeDesc] = useState('');
  const [contestPrizeCoins, setContestPrizeCoins] = useState('1000');
  const [contestEntryCoins, setContestEntryCoins] = useState('25');
  const [contestQuestions, setContestQuestions] = useState<ContestQuestion[]>([]);

  const [prizeTitle, setPrizeTitle] = useState('');
  const [prizeDesc, setPrizeDesc] = useState('');
  const [prizeValue, setPrizeValue] = useState('500');
  const [prizeCategory, setPrizeCategory] = useState<string>('نقدية / مالية');
  const [prizeCustomCategory, setPrizeCustomCategory] = useState('');
  const [prizeAddToWheel, setPrizeAddToWheel] = useState(true);
  const [prizeActivateStop, setPrizeActivateStop] = useState(false);
  const [prizeImageUrl, setPrizeImageUrl] = useState('/src/assets/images/ufo_prize_capsule_1795323639990.jpg');
  const [editingPrizeId, setEditingPrizeId] = useState<number | null>(null);
  const [editPrizeTitle, setEditPrizeTitle] = useState('');
  const [editPrizeDesc, setEditPrizeDesc] = useState('');
  const [editPrizeValue, setEditPrizeValue] = useState('0');
  const [editPrizeCategory, setEditPrizeCategory] = useState<string>('نقدية / مالية');
  const [editPrizeCustomCategory, setEditPrizeCustomCategory] = useState('');

  // Manual winners form state
  const [winnerMode, setWinnerMode] = useState<'player' | 'custom'>('player');
  const [winnerPlayerId, setWinnerPlayerId] = useState('');
  const [winnerCustomName, setWinnerCustomName] = useState('');
  const [winnerSourceTitle, setWinnerSourceTitle] = useState('');
  const [winnerPrizeTitle, setWinnerPrizeTitle] = useState('');
  const [winnerPrizeType, setWinnerPrizeType] = useState<string>('نقدية / مالية');
  const [winnerCustomPrizeType, setWinnerCustomPrizeType] = useState('');
  const [winnerCoins, setWinnerCoins] = useState('0');
  const [winnerCreditWallet, setWinnerCreditWallet] = useState(true);

  // Raffle Draw Studio state ("سحب القرعة لاختيار الفائزين")
  const [raffleSourceMode, setRaffleSourceMode] = useState<
    'all_players' | 'contest' | 'draw' | 'custom_names'
  >('all_players');
  const [raffleSourceId, setRaffleSourceId] = useState('');
  const [raffleCustomNamesText, setRaffleCustomNamesText] = useState('');
  const [raffleEventTitle, setRaffleEventTitle] = useState('');
  const [rafflePrizeTitle, setRafflePrizeTitle] = useState('');
  const [rafflePrizeType, setRafflePrizeType] = useState<string>('نقدية / مالية');
  const [raffleCustomPrizeType, setRaffleCustomPrizeType] = useState('');
  const [raffleCoins, setRaffleCoins] = useState('500');
  const [raffleWinnerCount, setRaffleWinnerCount] = useState('1');
  const [raffleCreditCoins, setRaffleCreditCoins] = useState(true);
  const [raffleFallbackAllPlayers, setRaffleFallbackAllPlayers] = useState(true);
  const [raffleRunning, setRaffleRunning] = useState(false);
  const [raffleResult, setRaffleResult] = useState<{
    seedHash: string;
    eventTitle: string;
    prizeTitle: string;
    prizeType: string;
    coinsAwarded: number;
    totalPoolCount: number;
    winners: Array<{
      id: number;
      username: string;
      prizeTitle: string;
      prizeType: string;
      coinsAwarded: number;
    }>;
  } | null>(null);

  const [surveyTitle, setSurveyTitle] = useState('');
  const [surveyQuestion, setSurveyQuestion] = useState('');
  const [surveyOptions, setSurveyOptions] = useState('ممتاز\nجيد جداً\nمقبول');
  const [surveyCoins, setSurveyCoins] = useState('40');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskCoins, setTaskCoins] = useState('30');
  const [taskSpins, setTaskSpins] = useState('1');

  const [promoCode, setPromoCode] = useState('');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoCoins, setPromoCoins] = useState('100');
  const [promoSpins, setPromoSpins] = useState('1');
  const [promoMaxUses, setPromoMaxUses] = useState('100');
  const [promoExpires, setPromoExpires] = useState('');

  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [wheelControlDraft, setWheelControlDraft] = useState('safe_pool');
  const [auditQuery, setAuditQuery] = useState('');
  const [selectedContestWinner, setSelectedContestWinner] = useState<Record<number, string>>({});
  const [smsStatus, setSmsStatus] = useState<{
    configured: boolean;
    activeProvider: 'webhook' | 'twilio' | 'vonage' | 'textbelt' | 'none';
    supportedProviders: Array<{ id: string; label: string; envVars: string[] }>;
  } | null>(null);
  const [smsTestPhone, setSmsTestPhone] = useState('');

  // Open-ended direct coin sale / recharge state
  const [directUserQuery, setDirectUserQuery] = useState('');
  const [directUserId, setDirectUserId] = useState('');
  const [directCoinsAmount, setDirectCoinsAmount] = useState('10000');
  const [directSpinsAmount, setDirectSpinsAmount] = useState('0');
  const [directPaymentMethod, setDirectPaymentMethod] = useState('شام كاش مباشر');
  const [directPaymentAmount, setDirectPaymentAmount] = useState('');
  const [directNotes, setDirectNotes] = useState('');

  // Supervisors management state
  const [supFullName, setSupFullName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supPassword, setSupPassword] = useState('');
  const [supTitle, setSupTitle] = useState('مشرف مالية وشحن');
  const [supAllPerms, setSupAllPerms] = useState(true);
  const [supSelectedPerms, setSupSelectedPerms] = useState<string[]>(['overview', 'players', 'shamcash']);
  const [promoteUserId, setPromoteUserId] = useState('');
  const [promoteTitle, setPromoteTitle] = useState('مشرف في البرنامج');
  const [promoteAllPerms, setPromoteAllPerms] = useState(true);
  const [promoteSelectedPerms, setPromoteSelectedPerms] = useState<string[]>(['overview', 'players', 'shamcash']);
  const [editingSupId, setEditingSupId] = useState<number | null>(null);
  const [editingSupTitle, setEditingSupTitle] = useState('');
  const [editingSupAllPerms, setEditingSupAllPerms] = useState(true);
  const [editingSupPerms, setEditingSupPerms] = useState<string[]>([]);

  const hasAccess = Boolean(user && (user.role === 'admin' || isAdminElevated));
  const rawPerms = (user?.adminPermissions || 'all').trim();
  const isFullSupervisor = Boolean(
    hasAccess && (isAdminElevated || rawPerms === 'all' || rawPerms === '')
  );
  const allowedTabSet = new Set(
    isFullSupervisor
      ? ['overview', 'players', 'shamcash', 'supervisors', 'games', 'contests', 'settings', 'reports']
      : [
          ...rawPerms.split(',').map((s) => s.trim()).filter(Boolean),
          ...(hasAccess ? ['lotto'] : []),
        ]
  );

  const loadBootstrapAndDashboard = async () => {
    setLoading(true);
    try {
      const bStatus = await apiRequest<{
        needsBootstrap: boolean;
        envPasscodeConfigured: boolean;
        hasAdminUser: boolean;
      }>('/api/admin/bootstrap-status');
      setBootstrapStatus(bStatus);

      if (hasAccess) {
        const [dash, sms] = await Promise.all([
          apiRequest<AdminDashboardPayload>('/api/admin/dashboard'),
          apiRequest<{
            configured: boolean;
            activeProvider: 'webhook' | 'twilio' | 'vonage' | 'textbelt' | 'none';
            supportedProviders: Array<{ id: string; label: string; envVars: string[] }>;
          }>('/api/admin/sms-status').catch(() => null),
        ]);
        setDashboard(dash);
        setSmsStatus(sms);
        setWheelControlDraft(
          dash.wheelControlMode === 'random' ? 'safe_pool' : dash.wheelControlMode || 'safe_pool'
        );
        const nextLottoDrafts: Record<number, number[]> = {};
        for (const r of dash.lottoRounds) {
          if (Array.isArray(r.presetWinningNumbers) && r.presetWinningNumbers.length > 0) {
            nextLottoDrafts[r.id] = [...r.presetWinningNumbers].sort((a, b) => a - b);
          }
        }
        setLottoPresetDrafts(nextLottoDrafts);
        const sMap: Record<string, string> = {};
        for (const s of dash.settings) sMap[s.key] = s.value;
        setSettingsForm(sMap);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحميل لوحة الإدارة.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBootstrapAndDashboard();
  }, [user?.id, user?.role, isAdminElevated]);

  useEffect(() => {
    if (hasAccess && !allowedTabSet.has(activeTab)) {
      const firstAllowed = Array.from(allowedTabSet)[0] as typeof activeTab | undefined;
      if (firstAllowed) {
        setActiveTab(firstAllowed);
      }
    }
  }, [hasAccess, rawPerms, activeTab]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiRequest<{
        token: string;
        user: UserProfile;
        isAdminElevated: boolean;
      }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({
          fullName: bootUsername,
          phone: bootPhone,
          password: bootPassword,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.isAdminElevated);
      setFeedback({ type: 'ok', text: 'تم إعداد حساب المدير الأول بنجاح.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إعداد حساب المدير.',
      });
    }
  };

  const handlePasscodeElevate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/admin/passcode-login', {
        method: 'POST',
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      setPasscodeInput('');
      if (user) onAuthenticated(user, true);
      setFeedback({ type: 'ok', text: 'تم تفعيل صلاحيات الإدارة للجلسة.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'رمز الإدارة غير صحيح.',
      });
    }
  };

  const runAction = async (fn: () => Promise<string | void>, successMessage: string) => {
    setFeedback(null);
    try {
      const customMsg = await fn();
      setFeedback({
        type: 'ok',
        text: typeof customMsg === 'string' && customMsg ? customMsg : successMessage,
      });
      await loadBootstrapAndDashboard();
      await onRefreshGlobal();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تنفيذ العملية.',
      });
    }
  };

  if (loading && !bootstrapStatus) {
    return <p className="text-sm text-[#8DB2CF]">جاري التحقق من صلاحيات الإدارة...</p>;
  }

  // Case 1: First-run admin setup
  if (bootstrapStatus?.needsBootstrap) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#38BDF8]/40 bg-[#0C2F54]/72 backdrop-blur-md p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#F0F8FF]">الإعداد الأولي لحساب المدير</h1>
            <p className="text-xs text-[#8DB2CF]">
              نموذج لمرة واحدة لتعيين أول مدير مسؤول عن منصة قيصر
            </p>
          </div>
        </div>

        {feedback && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleBootstrap} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-[#C8E1F5]">الاسم الثلاثي للمدير</label>
            <input
              type="text"
              required
              minLength={6}
              value={bootUsername}
              onChange={(e) => setBootUsername(e.target.value)}
              placeholder="مثال: خالد عبد الله السالم"
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-sm text-[#F0F8FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#C8E1F5]">رقم الهاتف</label>
            <input
              type="tel"
              required
              dir="ltr"
              value={bootPhone}
              onChange={(e) => setBootPhone(e.target.value)}
              placeholder="+966500000000"
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-left font-mono-num text-sm text-[#F0F8FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#C8E1F5]">كلمة المرور (8 أحرف على الأقل)</label>
            <input
              type="password"
              required
              minLength={8}
              value={bootPassword}
              onChange={(e) => setBootPassword(e.target.value)}
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-sm text-[#F0F8FF]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
          >
            تعيين حساب المدير والدخول
          </button>
        </form>
      </div>
    );
  }

  // Case 2: Not signed in or lacks admin privilege
  if (!hasAccess) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#F0F8FF]">لوحة الإدارة المحمية</h1>
            <p className="text-xs text-[#8DB2CF]">يتطلب الوصول التحقق من صلاحية المدير على الخادم</p>
          </div>
        </div>

        {feedback && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {feedback.text}
          </div>
        )}

        {!user ? (
          <div className="space-y-4">
            <p className="text-sm text-[#8DB2CF]">
              يرجى تسجيل الدخول بحساب المدير أولاً للوصول إلى أدوات الإدارة.
            </p>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[44px] w-full rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
            >
              تسجيل الدخول بحساب المدير
            </button>
          </div>
        ) : bootstrapStatus?.envPasscodeConfigured ? (
          <form onSubmit={handlePasscodeElevate} className="space-y-4">
            <p className="text-sm text-[#8DB2CF]">
              أدخل رمز الوصول الإداري المعتمد لتفعيل جلسة الإدارة لحسابك ({user.username}).
            </p>
            <input
              type="password"
              required
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="رمز الإدارة السري"
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-sm text-[#F0F8FF]"
            />
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
            >
              تفعيل صلاحيات الإدارة
            </button>
          </form>
        ) : (
          <p className="text-sm text-red-300">
            حسابك الحالي ({user.username}) لا يملك صلاحية مدير. يرجى تسجيل الدخول بحساب المدير المعين.
          </p>
        )}
      </div>
    );
  }

  if (!dashboard) {
    return <p className="text-sm text-[#8DB2CF]">جاري تحميل بيانات لوحة الإدارة...</p>;
  }

  const filteredPlayers = dashboard.players.filter(
    (p) =>
      p.username.toLowerCase().includes(playerQuery.toLowerCase()) ||
      p.phone.includes(playerQuery)
  );

  const filteredLogs = dashboard.auditLogs.filter(
    (l) =>
      l.actor_username.toLowerCase().includes(auditQuery.toLowerCase()) ||
      l.action.toLowerCase().includes(auditQuery.toLowerCase()) ||
      l.details.toLowerCase().includes(auditQuery.toLowerCase())
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-300/15 pb-5">
        <div>
          <p className="inline-flex items-center gap-2 text-xs text-[#38BDF8]">
            <UfoSaucerIcon className="h-3.5 w-6 text-[#7DD3FC]" />
            <span>صلاحيات إدارية موثقة على الخادم</span>
          </p>
          <h1 className="mt-1 text-3xl font-bold text-[#F0F8FF]">لوحة إدارة قيصر</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              apiDownload('/api/admin/export/excel', `caesar-report-${new Date().toISOString().slice(0, 10)}.xlsx`).catch(
                (err) => setFeedback({ type: 'err', text: err.message })
              )
            }
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-[#38BDF8]/40 bg-[#0E2640] px-4 py-2 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() =>
              apiDownload('/api/admin/export/word', `caesar-report-${new Date().toISOString().slice(0, 10)}.docx`).catch(
                (err) => setFeedback({ type: 'err', text: err.message })
              )
            }
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-sky-300/20 bg-[#0C2F54]/72 backdrop-blur-md px-4 py-2 text-xs font-bold text-[#F0F8FF] hover:bg-sky-300/10 cursor-pointer whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>تصدير Word</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Admin Sub-tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-1">
        {(
          [
            ['overview', 'الإحصائيات والنتائج'],
            ['players', 'اللاعبون والمنح المفتوح'],
            [
              'shamcash',
              `الشحن وشام كاش (${dashboard.shamCashRequests.filter((r) => r.status === 'pending').length})`,
            ],
            [
              'supervisors',
              `المشرفون (${dashboard.players.filter((p) => p.role === 'admin').length})`,
            ],
            ['games', 'العجلة والقرعة واللوتو'],
            ...(!allowedTabSet.has('games')
              ? ([['lotto', 'لوتو قيصر (مفتوح الصلاحيات)']] as const)
              : ([] as const)),
            ['contests', 'المسابقات والجوائز والقرعة'],
            ['settings', 'المهام والإعدادات'],
            ['reports', 'التقارير وسجل التدقيق'],
          ] as const
        )
          .filter(([id]) => allowedTabSet.has(id))
          .map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[40px] rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === id
                  ? 'bg-[#38BDF8] text-[#041220] font-bold'
                  : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
              }`}
            >
              {label}
            </button>
          ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              ['إجمالي الحسابات', dashboard.stats.totalPlayers],
              ['إجمالي مايار كوينز', dashboard.stats.totalCoins],
              ['الفرص المجانية المتاحة', dashboard.stats.totalFreeSpins],
              ['دورات العجلة المسجلة', dashboard.stats.totalWheelSpins],
              ['الفائزون الموثقون', dashboard.stats.totalWinners],
              ['الإحالات الموثقة', dashboard.stats.totalReferrals],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-5">
                <p className="text-xs text-[#8DB2CF]">{label}</p>
                <p className="mt-2 font-mono-num text-2xl font-bold text-[#BAE6FD]">
                  {Number(val).toLocaleString('en-US')}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-[#38BDF8]" />
                <h2 className="text-lg font-bold text-[#F0F8FF]">سجل الفائزين الموثق</h2>
              </div>
              {allowedTabSet.has('contests') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('contests')}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3.5 py-1.5 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>سحب القرعة / إضافة فائز</span>
                </button>
              )}
            </div>
            {dashboard.winners.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لا توجد نتائج فائزين مسجلة حتى الآن.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                    <tr>
                      <th className="px-3 py-2">المسابقة / الحدث</th>
                      <th className="px-3 py-2">الفائز</th>
                      <th className="px-3 py-2">الجائزة</th>
                      <th className="px-3 py-2">نوع الجائزة</th>
                      <th className="px-3 py-2">الكوينز</th>
                      <th className="px-3 py-2">التاريخ</th>
                      <th className="px-3 py-2">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {dashboard.winners.map((w) => (
                      <tr key={w.id}>
                        <td className="px-3 py-2.5 text-[#F0F8FF]">{w.source_title}</td>
                        <td className="px-3 py-2.5 font-bold text-[#38BDF8]">{w.username}</td>
                        <td className="px-3 py-2.5 text-[#C8E1F5]">{w.prize_title}</td>
                        <td className="px-3 py-2.5 text-xs text-[#BAE6FD]">
                          {resolvePrizeTypeLabel(w.prize_type)}
                        </td>
                        <td className="px-3 py-2.5 font-mono-num">{w.coins_awarded}</td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#7AA3C4]">
                          {w.created_at}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiRequest(`/api/admin/winners/${w.id}`, {
                                    method: 'DELETE',
                                  }),
                                'تم حذف سجل الفائز.'
                              )
                            }
                            aria-label="حذف سجل الفائز"
                            className="text-red-300 hover:text-red-200 cursor-pointer p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#38BDF8]" />
                <h2 className="text-lg font-bold text-[#F0F8FF]">سجل الإحالات ونشر التطبيق</h2>
              </div>
              <span className="text-xs text-[#8DB2CF]">
                يمكن تعديل مكافآت الإحالة من تبويب «المهام والإعدادات»
              </span>
            </div>
            {dashboard.recentReferrals.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لا توجد عمليات إحالة مسجلة حتى الآن.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                    <tr>
                      <th className="px-3 py-2">المُحيل</th>
                      <th className="px-3 py-2">اللاعب المسجل</th>
                      <th className="px-3 py-2">الكود</th>
                      <th className="px-3 py-2">مكافأة المُحيل</th>
                      <th className="px-3 py-2">مكافأة الجديد</th>
                      <th className="px-3 py-2">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {dashboard.recentReferrals.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2.5 font-bold text-[#BAE6FD]">{r.referrer_username}</td>
                        <td className="px-3 py-2.5 text-[#F0F8FF]">{r.referred_username}</td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#38BDF8]" dir="ltr">
                          {r.referral_code}
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#C8E1F5]">
                          +{r.referrer_coins_awarded} كوينز · +{r.referrer_spins_awarded} فرص
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-emerald-300">
                          +{r.referred_coins_awarded} كوينز
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#7AA3C4]">
                          {r.created_at}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PLAYERS & COINS AUDIT */}
      {activeTab === 'players' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#38BDF8]" />
              <h2 className="text-lg font-bold text-[#F0F8FF]">إدارة اللاعبين وتعديل الأرصدة</h2>
            </div>
            <input
              type="search"
              value={playerQuery}
              onChange={(e) => setPlayerQuery(e.target.value)}
              placeholder="ابحث بالاسم أو رقم الهاتف..."
              className="w-full sm:w-72 rounded-lg border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md px-3 py-2 text-sm text-[#F0F8FF]"
            />
          </div>

          {adjustTargetId !== null && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest(`/api/admin/players/${adjustTargetId}/adjust-coins`, {
                    method: 'POST',
                    body: JSON.stringify({
                      coinsDelta: Number(coinsDelta),
                      spinsDelta: Number(spinsDelta),
                      reason: adjustReason,
                    }),
                  });
                  setAdjustTargetId(null);
                  setCoinsDelta('0');
                  setSpinsDelta('0');
                  setAdjustReason('');
                }, 'تم منح وتحديث الرصيد بدون حدود وتوثيق العملية في سجل التدقيق.');
              }}
              className="rounded-xl border border-[#38BDF8]/40 bg-[#0F3963]/76 backdrop-blur-md p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-[#BAE6FD]">
                  منح وشحن كوينزات بدون حدود للاعب #{adjustTargetId}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {[1000, 10000, 50000, 100000, 1000000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setCoinsDelta(String(preset));
                        if (!adjustReason) {
                          setAdjustReason('منح كوينزات بعد تحويل مالي لشراء الكوينز');
                        }
                      }}
                      className="rounded border border-[#38BDF8]/40 bg-[#082240]/80 px-2.5 py-1 font-mono-num text-xs text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer"
                    >
                      +{preset.toLocaleString('en-US')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">
                    مايار كوينز (بدون حد أقصى — موجب للمنح أو سالب للخصم)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={coinsDelta}
                    onChange={(e) => setCoinsDelta(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">
                    تغير الفرص المجانية (موجب أو سالب)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={spinsDelta}
                    onChange={(e) => setSpinsDelta(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">السبب الموثق (إلزامي)</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="تحويل مالي لشراء كوينز / مكافأة"
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-[#38BDF8] px-5 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                >
                  منح وتوثيق الرصيد
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustTargetId(null)}
                  className="min-h-[40px] rounded-lg border border-sky-300/20 px-4 py-2 text-xs text-[#8DB2CF] cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                <tr>
                  <th className="px-4 py-3">اللاعب</th>
                  <th className="px-4 py-3">الهاتف</th>
                  <th className="px-4 py-3">الدور</th>
                  <th className="px-4 py-3">الكوينز</th>
                  <th className="px-4 py-3">الفرص</th>
                  <th className="px-4 py-3">الحالة</th>
                  <th className="px-4 py-3">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-300/10">
                {filteredPlayers.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium text-[#F0F8FF]">{p.username}</td>
                    <td className="px-4 py-3 font-mono-num text-xs text-[#8DB2CF]" dir="ltr">
                      {p.phone}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#38BDF8]">
                      {p.role === 'admin' ? p.admin_title || 'مشرف / مدير' : 'لاعب'}
                    </td>
                    <td className="px-4 py-3 font-mono-num font-bold text-[#BAE6FD]">
                      {p.mayar_coins.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-3 font-mono-num">{p.free_spins}</td>
                    <td className="px-4 py-3 text-xs">
                      {p.is_active === 1 ? 'نشط' : 'موقوف'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setAdjustTargetId(p.id)}
                          className="rounded border border-[#38BDF8]/40 px-2.5 py-1 text-xs text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer"
                        >
                          منح / تعديل الرصيد
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                apiRequest(`/api/admin/players/${p.id}/toggle-status`, {
                                  method: 'POST',
                                }),
                              'تم تحديث حالة الحساب.'
                            )
                          }
                          className="rounded border border-sky-300/20 px-2.5 py-1 text-xs text-[#C8E1F5] hover:bg-sky-300/10 cursor-pointer"
                        >
                          {p.is_active === 1 ? 'تعليق' : 'تفعيل'}
                        </button>
                        {isFullSupervisor && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiRequest(`/api/admin/players/${p.id}/role`, {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      role: p.role === 'admin' ? 'player' : 'admin',
                                      adminTitle: p.role === 'admin' ? '' : 'مشرف في البرنامج',
                                      permissions: 'all',
                                    }),
                                  }),
                                'تم تحديث الصلاحية.'
                              )
                            }
                            className="rounded border border-sky-300/20 px-2.5 py-1 text-xs text-[#8DB2CF] hover:bg-sky-300/10 cursor-pointer"
                          >
                            {p.role === 'admin' ? 'سحب الإشراف' : 'ترقية لمشرف'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: SHAM CASH REQUESTS & UNLIMITED GRANTS */}
      {activeTab === 'shamcash' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#38BDF8]/40 bg-[#0F3963]/80 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Coins className="h-5 w-5 text-[#38BDF8]" />
                <div>
                  <h2 className="text-lg font-bold text-[#F0F8FF]">
                    بيع ومنح الكوينزات مفتوح (بدون حدود) أثناء عمليات الشحن
                  </h2>
                  <p className="text-xs text-[#C8E1F5]">
                    اشحن رصيد أي مستخدم مباشرة بأي كمية غير محدودة من مايار كوينز عند إتمام عملية البيع أو التحويل المالي.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[10000, 50000, 100000, 500000, 1000000, 10000000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDirectCoinsAmount(String(preset))}
                    className="rounded-lg border border-[#38BDF8]/40 bg-[#082240]/80 px-2.5 py-1 font-mono-num text-xs text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer"
                  >
                    +{preset.toLocaleString('en-US')}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  const res = await apiRequest<{ message: string }>('/api/admin/coins/direct-recharge', {
                    method: 'POST',
                    body: JSON.stringify({
                      userId: Number(directUserId),
                      coinsAmount: directCoinsAmount,
                      spinsAmount: directSpinsAmount,
                      paymentMethod: directPaymentMethod,
                      paymentAmount: directPaymentAmount,
                      notes: directNotes,
                    }),
                  });
                  setDirectPaymentAmount('');
                  setDirectNotes('');
                  return res.message;
                }, 'تم منح وشحن الكوينزات بنجاح.');
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-4"
            >
              <div className="md:col-span-4 space-y-2">
                <label className="block text-xs text-[#C8E1F5]">ابحث واختر المستخدم المستفيد</label>
                <input
                  type="search"
                  value={directUserQuery}
                  onChange={(e) => setDirectUserQuery(e.target.value)}
                  placeholder="بحث بالاسم أو الهاتف..."
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-xs text-[#F0F8FF]"
                />
                <select
                  required
                  value={directUserId}
                  onChange={(e) => setDirectUserId(e.target.value)}
                  className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                >
                  <option value="">— اختر حساب اللاعب —</option>
                  {dashboard.players
                    .filter((p) => {
                      const q = directUserQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        p.username.toLowerCase().includes(q) ||
                        p.phone.toLowerCase().includes(q) ||
                        String(p.id) === q
                      );
                    })
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.id} · {p.username} ({p.phone}) — رصيده: {p.mayar_coins.toLocaleString('en-US')}
                      </option>
                    ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="mb-1 block text-xs text-[#C8E1F5]">
                  كمية الكوينز الممنوحة (مفتوح بلا حد أقصى)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={directCoinsAmount}
                  onChange={(e) => setDirectCoinsAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#38BDF8]/40 bg-[#082240]/90 px-3 py-2 font-mono-num text-base font-bold text-[#38BDF8]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs text-[#C8E1F5]">فرص مجانية إضافية</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={directSpinsAmount}
                  onChange={(e) => setDirectSpinsAmount(e.target.value)}
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="mb-1 block text-xs text-[#C8E1F5]">طريقة الدفع / الشحن</label>
                <select
                  value={directPaymentMethod}
                  onChange={(e) => setDirectPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                >
                  <option value="شام كاش مباشر">شام كاش مباشر</option>
                  <option value="دفع نقدي / وكيل">دفع نقدي / وكيل</option>
                  <option value="حوالة مالية">حوالة مالية</option>
                  <option value="شحن ترويجي مفتوح">شحن ترويجي مفتوح</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="mb-1 block text-xs text-[#C8E1F5]">
                  المبلغ المدفوع / مرجع البيع (اختياري)
                </label>
                <input
                  type="text"
                  value={directPaymentAmount}
                  onChange={(e) => setDirectPaymentAmount(e.target.value)}
                  placeholder="مثال: 50$ أو مرجع #4821"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
              </div>

              <div className="md:col-span-5">
                <label className="mb-1 block text-xs text-[#C8E1F5]">ملاحظة عملية الشحن (اختياري)</label>
                <input
                  type="text"
                  value={directNotes}
                  onChange={(e) => setDirectNotes(e.target.value)}
                  placeholder="توثيق استلام المبلغ أو باقة الشحن"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
              </div>

              <div className="md:col-span-3 flex items-end">
                <button
                  type="submit"
                  disabled={!directUserId || !directCoinsAmount}
                  className="w-full min-h-[42px] rounded-lg bg-[#38BDF8] px-4 py-2 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 cursor-pointer"
                >
                  منح وشحن الكوينزات فوراً
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl border border-[#38BDF8]/30 bg-[#0F3963]/76 backdrop-blur-md p-5">
            <h2 className="text-lg font-bold text-[#BAE6FD]">
              طلبات محفظة شام كاش الواردة (اعتماد شحن الكوينز وتحويل الجوائز المالية)
            </h2>
            <p className="mt-1 text-xs text-[#C8E1F5]">
              راجع حوالات شراء مايار كوينز وامنح الكمية المطلوبة أو أي كمية مخصصة مفتوحة بدون حدود بعد تأكيد استلام المال، أو نفّذ تحويلات الجوائز المالية إلى محافظ شام كاش للاعبين.
            </p>
          </div>

          {dashboard.shamCashRequests.length === 0 ? (
            <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 text-sm text-[#8DB2CF]">
              لا توجد طلبات شحن أو سحب عبر محفظة شام كاش حتى الآن.
            </div>
          ) : (
            <div className="space-y-4">
              {dashboard.shamCashRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#F0F8FF]">
                        #{req.id} ·{' '}
                        {req.request_type === 'buy_coins'
                          ? 'طلب شراء وشحن كوينز (حوالة واردة)'
                          : 'طلب تحويل جائزة مالية (سحب صادر)'}
                        {' · '}
                        <span className="text-[#38BDF8]">{req.full_name || req.username}</span>
                      </p>
                      <p className="text-xs text-[#8DB2CF]">
                        الهاتف: <span className="font-mono-num" dir="ltr">{req.phone}</span> · محفظة شام كاش:{' '}
                        <span className="font-mono-num text-[#BAE6FD]" dir="ltr">
                          {req.sham_cash_account}
                        </span>
                        {req.transfer_reference ? (
                          <>
                            {' '}
                            · رقم الإشعار:{' '}
                            <span className="font-mono-num text-[#38BDF8]" dir="ltr">
                              {req.transfer_reference}
                            </span>
                          </>
                        ) : null}
                      </p>
                      {req.notes && <p className="text-xs text-[#C8E1F5]">ملاحظة اللاعب: {req.notes}</p>}
                    </div>

                    <div className="text-left space-y-1">
                      <p className="font-mono-num text-base font-bold text-[#BAE6FD]">
                        {req.amount_money} وحدة مالية · {req.coins_amount.toLocaleString('en-US')} كوينز
                      </p>
                      <p className="text-xs">
                        الحالة:{' '}
                        <span
                          className={
                            req.status === 'approved'
                              ? 'text-emerald-300 font-bold'
                              : req.status === 'rejected'
                              ? 'text-red-300 font-bold'
                              : 'text-[#38BDF8] font-bold'
                          }
                        >
                          {req.status === 'approved'
                            ? 'معتمد ومُنفذ'
                            : req.status === 'rejected'
                            ? 'مرفوض'
                            : 'بانتظار المراجعة'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {req.status === 'pending' ? (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 border-t border-sky-300/15 pt-4">
                      {req.request_type === 'buy_coins' && (
                        <div className="md:col-span-3">
                          <label className="mb-1 block text-[11px] text-[#8DB2CF]">
                            كمية الكوينز الممنوحة (مفتوح بلا حدود)
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={shamOverrideCoins[req.id] ?? String(req.coins_amount)}
                            onChange={(e) =>
                              setShamOverrideCoins({ ...shamOverrideCoins, [req.id]: e.target.value })
                            }
                            className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#38BDF8]"
                          />
                        </div>
                      )}
                      <div className={req.request_type === 'buy_coins' ? 'md:col-span-5' : 'md:col-span-8'}>
                        <label className="mb-1 block text-[11px] text-[#8DB2CF]">
                          مرجع التحويل / ملاحظة الإدارة
                        </label>
                        <input
                          type="text"
                          value={shamAdminNote[req.id] ?? ''}
                          onChange={(e) =>
                            setShamAdminNote({ ...shamAdminNote, [req.id]: e.target.value })
                          }
                          placeholder={
                            req.request_type === 'buy_coins'
                              ? 'تم التأكد من وصول الحوالة في شام كاش'
                              : 'رقم إشعار تحويل الجائزة عبر شام كاش'
                          }
                          className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                        />
                      </div>
                      <div className="md:col-span-4 flex items-end gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                apiRequest(`/api/admin/sham-cash/${req.id}/review`, {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    decision: 'approved',
                                    adminNote: shamAdminNote[req.id] || '',
                                    overrideCoins:
                                      req.request_type === 'buy_coins'
                                        ? Number(shamOverrideCoins[req.id] ?? req.coins_amount)
                                        : undefined,
                                  }),
                                }),
                              req.request_type === 'buy_coins'
                                ? 'تم تأكيد التحويل ومنح الكوينز للاعب.'
                                : 'تم تأكيد تحويل الجائزة المالية للاعب.'
                            )
                          }
                          className="min-h-[40px] flex-1 rounded-lg bg-[#38BDF8] px-3 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
                        >
                          {req.request_type === 'buy_coins' ? 'اعتماد ومنح الكوينز' : 'تأكيد التحويل المالي'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                apiRequest(`/api/admin/sham-cash/${req.id}/review`, {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    decision: 'rejected',
                                    adminNote: shamAdminNote[req.id] || '',
                                  }),
                                }),
                              req.request_type === 'withdraw_prize'
                                ? 'تم رفض الطلب واسترداد الكوينز لحساب اللاعب.'
                                : 'تم رفض طلب الشحن.'
                            )
                          }
                          className="min-h-[40px] rounded-lg border border-red-500/40 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-500/15 cursor-pointer"
                        >
                          رفض
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="border-t border-sky-300/15 pt-3 text-xs text-[#8DB2CF]">
                      ملاحظة الإدارة: {req.admin_note || '—'} · تاريخ الإنشاء:{' '}
                      <span className="font-mono-num">{req.created_at}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SUPERVISORS MANAGEMENT */}
      {activeTab === 'supervisors' && isFullSupervisor && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Create brand-new supervisor */}
            <section className="rounded-xl border border-[#38BDF8]/35 bg-[#0C2F54]/80 backdrop-blur-md p-6 space-y-4">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#38BDF8]" />
                <h2 className="text-lg font-bold text-[#F0F8FF]">إضافة مشرف جديد للبرنامج</h2>
              </div>
              <p className="text-xs text-[#A7C8E2]">
                أنشئ حساب مشرف جديد برقم هاتف وكلمة مرور وحدد مسماه وصلاحياته في لوحة التحكم.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(async () => {
                    const res = await apiRequest<{ message: string }>('/api/admin/supervisors', {
                      method: 'POST',
                      body: JSON.stringify({
                        fullName: supFullName,
                        phone: supPhone,
                        password: supPassword,
                        adminTitle: supTitle,
                        permissions: supAllPerms ? 'all' : supSelectedPerms,
                      }),
                    });
                    setSupFullName('');
                    setSupPhone('');
                    setSupPassword('');
                    return res.message;
                  }, 'تمت إضافة المشرف بنجاح.');
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#C8E1F5]">الاسم الثلاثي للمشرف</label>
                    <input
                      type="text"
                      required
                      value={supFullName}
                      onChange={(e) => setSupFullName(e.target.value)}
                      placeholder="مثال: سامر علي المحمد"
                      className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#C8E1F5]">رقم الهاتف</label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={supPhone}
                      onChange={(e) => setSupPhone(e.target.value)}
                      placeholder="+9639XXXXXXXX"
                      className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-left font-mono-num text-sm text-[#F0F8FF]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#C8E1F5]">كلمة المرور (8 أحرف فأكثر)</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={supPassword}
                      onChange={(e) => setSupPassword(e.target.value)}
                      placeholder="كلمة مرور قوية"
                      className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#C8E1F5]">المسمى الإشرافي</label>
                    <input
                      type="text"
                      value={supTitle}
                      onChange={(e) => setSupTitle(e.target.value)}
                      placeholder="مشرف شحن ومالية"
                      className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-sky-300/15 bg-[#082240]/70 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#BAE6FD] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={supAllPerms}
                      onChange={(e) => setSupAllPerms(e.target.checked)}
                      className="accent-[#38BDF8]"
                    />
                    <span>منح كامل صلاحيات الإدارة (مشرف عام)</span>
                  </label>
                  {!supAllPerms && (
                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-[#C8E1F5]">
                      {(
                        [
                          ['overview', 'الإحصائيات والنتائج'],
                          ['players', 'اللاعبون والمنح المفتوح'],
                          ['shamcash', 'الشحن وشام كاش'],
                          ['games', 'العجلة والقرعة واللوتو'],
                          ['contests', 'المسابقات والجوائز'],
                          ['settings', 'المهام والإعدادات'],
                          ['reports', 'التقارير وسجل التدقيق'],
                        ] as const
                      ).map(([permKey, permLabel]) => (
                        <label key={permKey} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={supSelectedPerms.includes(permKey)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSupSelectedPerms([...supSelectedPerms, permKey]);
                              } else {
                                setSupSelectedPerms(supSelectedPerms.filter((k) => k !== permKey));
                              }
                            }}
                            className="accent-[#38BDF8]"
                          />
                          <span>{permLabel}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-lg bg-[#38BDF8] px-5 py-2 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
                >
                  إنشاء وإضافة المشرف
                </button>
              </form>
            </section>

            {/* Promote existing player to supervisor */}
            <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-[#38BDF8]" />
                <h2 className="text-lg font-bold text-[#F0F8FF]">ترقية مستخدم حالي إلى مشرف</h2>
              </div>
              <p className="text-xs text-[#A7C8E2]">
                إذا كان لدى المشرف حساب مسجل مسبقاً في المنصة، يمكنك ترقيته مباشرة وتحديد صلاحياته دون إعادة التسجيل.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!promoteUserId) return;
                  runAction(
                    async () => {
                      await apiRequest(`/api/admin/players/${promoteUserId}/role`, {
                        method: 'POST',
                        body: JSON.stringify({
                          role: 'admin',
                          adminTitle: promoteTitle,
                          permissions: promoteAllPerms ? 'all' : promoteSelectedPerms,
                        }),
                      });
                      setPromoteUserId('');
                    },
                    'تمت ترقية الحساب إلى مشرف بنجاح.'
                  );
                }}
                className="space-y-3"
              >
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">اختر الحساب المسجل</label>
                  <select
                    required
                    value={promoteUserId}
                    onChange={(e) => setPromoteUserId(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  >
                    <option value="">— اختر لاعباً لترقيته —</option>
                    {dashboard.players
                      .filter((p) => p.role === 'player')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.id} · {p.username} ({p.phone})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">المسمى الإشرافي</label>
                  <input
                    type="text"
                    value={promoteTitle}
                    onChange={(e) => setPromoteTitle(e.target.value)}
                    placeholder="مشرف في البرنامج"
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                </div>

                <div className="rounded-lg border border-sky-300/15 bg-[#082240]/70 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#BAE6FD] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={promoteAllPerms}
                      onChange={(e) => setPromoteAllPerms(e.target.checked)}
                      className="accent-[#38BDF8]"
                    />
                    <span>صلاحية كاملة لجميع الأقسام</span>
                  </label>
                  {!promoteAllPerms && (
                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-[#C8E1F5]">
                      {(
                        [
                          ['overview', 'الإحصائيات والنتائج'],
                          ['players', 'اللاعبون والمنح المفتوح'],
                          ['shamcash', 'الشحن وشام كاش'],
                          ['games', 'العجلة والقرعة واللوتو'],
                          ['contests', 'المسابقات والجوائز'],
                          ['settings', 'المهام والإعدادات'],
                          ['reports', 'التقارير وسجل التدقيق'],
                        ] as const
                      ).map(([permKey, permLabel]) => (
                        <label key={permKey} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={promoteSelectedPerms.includes(permKey)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setPromoteSelectedPerms([...promoteSelectedPerms, permKey]);
                              } else {
                                setPromoteSelectedPerms(promoteSelectedPerms.filter((k) => k !== permKey));
                              }
                            }}
                            className="accent-[#38BDF8]"
                          />
                          <span>{permLabel}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!promoteUserId}
                  className="w-full min-h-[42px] rounded-lg border border-[#38BDF8]/50 bg-[#0E2640] px-5 py-2 text-sm font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] disabled:opacity-50 cursor-pointer"
                >
                  ترقية إلى مشرف الآن
                </button>
              </form>
            </section>
          </div>

          {/* Current supervisors table */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#38BDF8]" />
              <h2 className="text-lg font-bold text-[#F0F8FF]">قائمة المشرفين والمدراء الحاليين</h2>
            </div>

            {editingSupId !== null && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(async () => {
                    const res = await apiRequest<{ message: string }>(`/api/admin/supervisors/${editingSupId}`, {
                      method: 'PATCH',
                      body: JSON.stringify({
                        adminTitle: editingSupTitle,
                        permissions: editingSupAllPerms ? 'all' : editingSupPerms,
                      }),
                    });
                    setEditingSupId(null);
                    return res.message;
                  }, 'تم تحديث صلاحيات المشرف.');
                }}
                className="rounded-xl border border-[#38BDF8]/40 bg-[#0F3963]/80 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#BAE6FD]">تعديل صلاحيات المشرف #{editingSupId}</h3>
                  <button
                    type="button"
                    onClick={() => setEditingSupId(null)}
                    className="text-xs text-[#8DB2CF] hover:text-[#F0F8FF] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#C8E1F5]">المسمى الإشرافي</label>
                    <input
                      type="text"
                      value={editingSupTitle}
                      onChange={(e) => setEditingSupTitle(e.target.value)}
                      className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#BAE6FD] cursor-pointer pb-2">
                      <input
                        type="checkbox"
                        checked={editingSupAllPerms}
                        onChange={(e) => setEditingSupAllPerms(e.target.checked)}
                        className="accent-[#38BDF8]"
                      />
                      <span>صلاحية كاملة لجميع الأقسام</span>
                    </label>
                  </div>
                </div>
                {!editingSupAllPerms && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-[#C8E1F5]">
                    {(
                      [
                        ['overview', 'الإحصائيات'],
                        ['players', 'اللاعبون'],
                        ['shamcash', 'الشحن وشام كاش'],
                        ['games', 'العجلة والقرعة'],
                        ['contests', 'المسابقات'],
                        ['settings', 'الإعدادات'],
                        ['reports', 'التقارير'],
                      ] as const
                    ).map(([permKey, permLabel]) => (
                      <label key={permKey} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingSupPerms.includes(permKey)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditingSupPerms([...editingSupPerms, permKey]);
                            } else {
                              setEditingSupPerms(editingSupPerms.filter((k) => k !== permKey));
                            }
                          }}
                          className="accent-[#38BDF8]"
                        />
                        <span>{permLabel}</span>
                      </label>
                    ))}
                  </div>
                )}
                <button
                  type="submit"
                  className="rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                >
                  حفظ التعديلات
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                  <tr>
                    <th className="px-4 py-3">المشرف</th>
                    <th className="px-4 py-3">الهاتف</th>
                    <th className="px-4 py-3">المسمى</th>
                    <th className="px-4 py-3">نطاق الصلاحيات</th>
                    <th className="px-4 py-3">الحالة</th>
                    <th className="px-4 py-3">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-300/10">
                  {dashboard.players
                    .filter((p) => p.role === 'admin')
                    .map((sup) => {
                      const perms = (sup.admin_permissions || 'all').trim();
                      return (
                        <tr key={sup.id}>
                          <td className="px-4 py-3 font-bold text-[#F0F8FF]">{sup.username}</td>
                          <td className="px-4 py-3 font-mono-num text-xs text-[#8DB2CF]" dir="ltr">
                            {sup.phone}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#38BDF8]">
                            {sup.admin_title || 'مدير عام'}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#C8E1F5]">
                            {perms === 'all' || !perms ? 'صلاحية كاملة' : perms}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {sup.is_active === 1 ? 'نشط' : 'موقوف'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSupId(sup.id);
                                  setEditingSupTitle(sup.admin_title || 'مشرف');
                                  const isAll = !sup.admin_permissions || sup.admin_permissions === 'all';
                                  setEditingSupAllPerms(isAll);
                                  setEditingSupPerms(
                                    isAll
                                      ? ['overview', 'players', 'shamcash']
                                      : (sup.admin_permissions || '')
                                          .split(',')
                                          .map((s) => s.trim())
                                          .filter(Boolean)
                                  );
                                }}
                                className="rounded border border-[#38BDF8]/40 px-2.5 py-1 text-xs text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer"
                              >
                                تعديل الصلاحيات
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiRequest(`/api/admin/players/${sup.id}/role`, {
                                        method: 'POST',
                                        body: JSON.stringify({ role: 'player' }),
                                      }),
                                    'تم سحب صلاحية الإشراف وإعادته لحساب لاعب.'
                                  )
                                }
                                className="rounded border border-red-400/35 px-2.5 py-1 text-xs text-red-200 hover:bg-red-500/15 cursor-pointer"
                              >
                                سحب الإشراف
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: GAMES MANAGEMENT */}
      {activeTab === 'games' && (
        <div className="space-y-8">
          {/* Wheel Management */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#F0F8FF]">إدارة هدايا عجلة قيصر وأوضاع التوقف</h2>
            </div>

            {/* Admin Wheel Stop Controller */}
            <div className="rounded-xl border border-[#38BDF8]/40 bg-[#0F3963]/76 backdrop-blur-md p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#38BDF8]">برمجة نتيجة توقف العجلة الأفقية</p>
                  <h3 className="mt-0.5 text-base font-bold text-[#F0F8FF]">
                    {(() => {
                      const activeMode = dashboard.wheelControlMode || 'safe_pool';
                      if (activeMode === 'safe_pool' || activeMode === 'random') {
                        return 'الوضع النشط حالياً: التوقف على (تكرار أو كوينزات أو حظ أوفر فقط)';
                      }
                      if (activeMode === 'better_luck') {
                        return 'الوضع النشط حالياً: التوقف دائماً على «حظ أوفر»';
                      }
                      if (activeMode === 'motorcycle') {
                        return 'الوضع النشط حالياً: التوقف دائماً عند «الموتور» فقط';
                      }
                      if (activeMode === 'screen') {
                        return 'الوضع النشط حالياً: التوقف دائماً عند «الشاشة» فقط';
                      }
                      if (activeMode === 'laptop') {
                        return 'الوضع النشط حالياً: التوقف دائماً عند «اللابتوب» فقط';
                      }
                      if (activeMode === 'phone') {
                        return 'الوضع النشط حالياً: التوقف دائماً عند «الهاتف» فقط';
                      }
                      if (activeMode === 'dollar') {
                        return 'الوضع النشط حالياً: التوقف دائماً عند «عملة الدولار» فقط';
                      }
                      if (activeMode.startsWith('custom:')) {
                        const modeId = activeMode.slice('custom:'.length).trim();
                        const custom = (dashboard.wheelCustomModes || []).find((m) => m.id === modeId);
                        if (custom) {
                          return `الوضع النشط حالياً (مخصص): «${custom.name}»`;
                        }
                      }
                      const lockedSeg = dashboard.wheelSegments.find(
                        (seg) => String(seg.id) === activeMode && seg.is_active === 1
                      );
                      return lockedSeg
                        ? `الوضع النشط حالياً: التوقف دائماً على «${lockedSeg.label}»`
                        : 'الوضع النشط حالياً: التوقف على (تكرار أو كوينزات أو حظ أوفر فقط)';
                    })()}
                  </h3>
                  <p className="mt-1 text-xs text-[#C8E1F5]">
                    يمكنك التبديل فوراً بين الأوضاع الجاهزة، أو تثبيت العجلة على أي هدية، أو إنشاء أوضاع توقف جديدة مخصصة تضم هدية واحدة أو عدة هدايا.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () =>
                          apiRequest('/api/admin/wheel/control', {
                            method: 'PUT',
                            body: JSON.stringify({ mode: 'safe_pool' }),
                          }),
                        'تم تفعيل التوقف على: تكرار أو كوينزات أو حظ أوفر فقط.'
                      )
                    }
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                      (dashboard.wheelControlMode || 'safe_pool') === 'safe_pool' ||
                      dashboard.wheelControlMode === 'random'
                        ? 'bg-[#38BDF8] text-[#041220]'
                        : 'border border-[#38BDF8]/45 bg-[#082240]/80 text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220]'
                    }`}
                  >
                    تكرار / كوينزات / حظ أوفر (الافتراضي)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () =>
                          apiRequest('/api/admin/wheel/control', {
                            method: 'PUT',
                            body: JSON.stringify({ mode: 'better_luck' }),
                          }),
                        'تم تثبيت العجلة على «حظ أوفر» دائماً.'
                      )
                    }
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                      dashboard.wheelControlMode === 'better_luck'
                        ? 'bg-[#38BDF8] text-[#041220]'
                        : 'border border-sky-300/20 bg-[#082240]/80 text-[#C8E1F5] hover:bg-sky-300/10'
                    }`}
                  >
                    دائماً حظ أوفر
                  </button>
                </div>
              </div>

              {/* Dynamic Per-Prize Quick Stop Options (auto-generated for every active prize/gift) */}
              <div className="border-t border-sky-300/15 pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#F0F8FF]">
                    خيارات التوقف السريع حسب الجوائز (يُضاف خيار توقف تلقائياً لأي جائزة تضيفها)
                  </p>
                  <span className="text-[11px] font-mono-num text-[#8DB2CF]">
                    {
                      dashboard.wheelSegments.filter(
                        (s) => s.is_active === 1 && !/حظ\s*أوفر/i.test(s.label)
                      ).length
                    }{' '}
                    خيار متاح
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {dashboard.wheelSegments
                    .filter((s) => s.is_active === 1 && !/حظ\s*أوفر/i.test(s.label))
                    .map((s) => {
                      const activeMode = dashboard.wheelControlMode || 'safe_pool';
                      const isMotoSeg = /موتور|متور|دراجة\s*نارية/i.test(s.label);
                      const isScreenSeg = /شاشة|شاشه|تلفاز|تلفزيون/i.test(s.label);
                      const isLaptopSeg = /لابتوب|لاب\s*توب|حاسوب|كمبيوتر/i.test(s.label);
                      const isPhoneSeg = /هاتف|شاومي|موبايل|جوال|xiaomi/i.test(s.label);
                      const isDollarSeg = /دولار|\$|usd/i.test(s.label);
                      const isLockedHere =
                        activeMode === String(s.id) ||
                        (activeMode === 'motorcycle' && isMotoSeg) ||
                        (activeMode === 'screen' && isScreenSeg) ||
                        (activeMode === 'laptop' && isLaptopSeg) ||
                        (activeMode === 'phone' && isPhoneSeg) ||
                        (activeMode === 'dollar' && isDollarSeg);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                apiRequest('/api/admin/wheel/control', {
                                  method: 'PUT',
                                  body: JSON.stringify({ mode: String(s.id) }),
                                }),
                              `تم تثبيت العجلة لتتوقف عند «${s.label}» فقط.`
                            )
                          }
                          className={`inline-flex items-center gap-2 min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                            isLockedHere
                              ? 'bg-emerald-400 text-[#041220] shadow-sm shadow-emerald-400/25'
                              : 'border border-sky-300/25 bg-[#082240]/80 text-[#E0F2FE] hover:border-[#38BDF8] hover:bg-[#38BDF8]/15'
                          }`}
                        >
                          <img
                            src={s.image_url || WHEEL_IMAGE_OPTIONS[0].value}
                            alt={s.label}
                            referrerPolicy="no-referrer"
                            className="h-5 w-6 rounded object-cover shrink-0"
                          />
                          <span>
                            {isLockedHere ? '✓ ' : ''}توقف عند «{s.label}» فقط
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Saved Custom Stop Modes + Create New Mode */}
              <div className="border-t border-sky-300/15 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#F0F8FF]">أوضاع التوقف المخصصة للعجلة</p>
                    <p className="text-[11px] text-[#8DB2CF]">
                      أنشئ أوضاعاً جديدة من داخل التطبيق وحدد الهدايا التي تتوقف عندها العجلة فقط.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (showModeBuilder && !editingModeId) {
                        setShowModeBuilder(false);
                      } else {
                        setEditingModeId(null);
                        setCustomModeName('');
                        setCustomModeSegIds([]);
                        setCustomModeActivateNow(true);
                        setShowModeBuilder(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/45 bg-[#082240]/85 px-3 py-1.5 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>إضافة وضع توقف جديد</span>
                  </button>
                </div>

                {(dashboard.wheelCustomModes || []).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {(dashboard.wheelCustomModes || []).map((m) => {
                      const isActiveCustom = dashboard.wheelControlMode === `custom:${m.id}`;
                      const segNames = m.segmentIds
                        .map((id) => dashboard.wheelSegments.find((s) => s.id === id)?.label)
                        .filter(Boolean)
                        .join('، ');
                      return (
                        <div
                          key={m.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                            isActiveCustom
                              ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#F0F8FF]'
                              : 'border-sky-300/20 bg-[#082240]/75 text-[#C8E1F5]'
                          }`}
                          title={segNames ? `الهدايا: ${segNames}` : undefined}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiRequest('/api/admin/wheel/control', {
                                    method: 'PUT',
                                    body: JSON.stringify({ mode: `custom:${m.id}` }),
                                  }),
                                `تم تفعيل الوضع المخصص: ${m.name}`
                              )
                            }
                            className="font-bold cursor-pointer hover:text-[#38BDF8]"
                          >
                            {isActiveCustom ? '✓ ' : ''}
                            {m.name} ({m.segmentIds.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingModeId(m.id);
                              setCustomModeName(m.name);
                              setCustomModeSegIds(m.segmentIds);
                              setCustomModeActivateNow(false);
                              setShowModeBuilder(true);
                            }}
                            aria-label="تعديل الوضع"
                            className="text-sky-300 hover:text-sky-100 cursor-pointer px-1"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiRequest(`/api/admin/wheel/modes/${m.id}`, {
                                    method: 'DELETE',
                                  }),
                                `تم حذف وضع التوقف «${m.name}».`
                              )
                            }
                            aria-label="حذف الوضع"
                            className="text-red-300 hover:text-red-200 cursor-pointer px-0.5"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {showModeBuilder && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(async () => {
                        if (editingModeId) {
                          await apiRequest(`/api/admin/wheel/modes/${editingModeId}`, {
                            method: 'PUT',
                            body: JSON.stringify({
                              name: customModeName,
                              segmentIds: customModeSegIds,
                            }),
                          });
                        } else {
                          await apiRequest('/api/admin/wheel/modes', {
                            method: 'POST',
                            body: JSON.stringify({
                              name: customModeName,
                              segmentIds: customModeSegIds,
                              activateNow: customModeActivateNow,
                            }),
                          });
                        }
                        setShowModeBuilder(false);
                        setEditingModeId(null);
                        setCustomModeName('');
                        setCustomModeSegIds([]);
                      }, editingModeId ? 'تم تحديث وضع التوقف المخصص.' : 'تم إنشاء وضع التوقف الجديد للعجلة.');
                    }}
                    className="rounded-lg border border-[#38BDF8]/30 bg-[#082240]/85 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#38BDF8]">
                        {editingModeId ? 'تعديل وضع التوقف المخصص' : 'إنشاء وضع توقف جديد للعجلة'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowModeBuilder(false);
                          setEditingModeId(null);
                        }}
                        className="text-xs text-[#8DB2CF] hover:text-[#F0F8FF] cursor-pointer"
                      >
                        إغلاق
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={customModeName}
                      onChange={(e) => setCustomModeName(e.target.value)}
                      placeholder="اسم الوضع الجديد (مثلاً: توقف على الآيفون فقط، أو وضع الهدايا الكبرى)"
                      className="w-full rounded-lg border border-sky-300/20 bg-[#0C2F54]/80 px-3 py-2 text-xs text-[#F0F8FF]"
                    />
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-[#C8E1F5]">
                        اختر الهدية أو مجموعة الهدايا التي يُسمح للعجلة بالتوقف عندها في هذا الوضع:
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {dashboard.wheelSegments
                          .filter((s) => s.is_active === 1)
                          .map((s) => {
                            const checked = customModeSegIds.includes(s.id);
                            return (
                              <label
                                key={s.id}
                                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#F0F8FF]'
                                    : 'border-sky-300/15 bg-[#0C2F54]/60 text-[#C8E1F5]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setCustomModeSegIds((prev) =>
                                      prev.includes(s.id)
                                        ? prev.filter((id) => id !== s.id)
                                        : [...prev, s.id]
                                    )
                                  }
                                  className="accent-[#38BDF8]"
                                />
                                <img
                                  src={s.image_url || WHEEL_IMAGE_OPTIONS[0].value}
                                  alt={s.label}
                                  referrerPolicy="no-referrer"
                                  className="h-6 w-7 rounded object-cover shrink-0"
                                />
                                <span className="truncate">{s.label}</span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {!editingModeId ? (
                        <label className="flex items-center gap-2 text-xs text-[#C8E1F5] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={customModeActivateNow}
                            onChange={(e) => setCustomModeActivateNow(e.target.checked)}
                            className="accent-[#38BDF8]"
                          />
                          <span>تفعيل هذا الوضع على العجلة فوراً بعد الحفظ</span>
                        </label>
                      ) : (
                        <span />
                      )}
                      <button
                        type="submit"
                        disabled={customModeSegIds.length === 0 || !customModeName.trim()}
                        className="rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 cursor-pointer"
                      >
                        {editingModeId ? 'حفظ التعديلات' : 'حفظ الوضع الجديد'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-sky-300/15 pt-4">
                <label className="text-xs text-[#C8E1F5]">اختر أي وضع أو هدية لإيقاف العجلة عليها:</label>
                <select
                  value={wheelControlDraft}
                  onChange={(e) => setWheelControlDraft(e.target.value)}
                  className="min-w-[240px] flex-1 sm:flex-none rounded-lg border border-sky-300/20 bg-[#082240]/80 px-3 py-2 text-xs text-[#F0F8FF]"
                >
                  <option value="safe_pool">توقف عشوائي على (تكرار أو كوينزات أو حظ أوفر فقط)</option>
                  <option value="motorcycle">دائماً «الموتور» فقط</option>
                  <option value="screen">دائماً «الشاشة» فقط</option>
                  <option value="laptop">دائماً «اللابتوب» فقط</option>
                  <option value="phone">دائماً «الهاتف (شاومي)» فقط</option>
                  <option value="dollar">دائماً «عملة الدولار» فقط</option>
                  <option value="better_luck">دائماً «حظ أوفر»</option>
                  {(dashboard.wheelCustomModes || []).map((m) => (
                    <option key={m.id} value={`custom:${m.id}`}>
                      وضع مخصص: {m.name} ({m.segmentIds.length} هدايا)
                    </option>
                  ))}
                  {dashboard.wheelSegments
                    .filter((s) => s.is_active === 1)
                    .map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        تثبيت التوقف على: {s.label}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      () =>
                        apiRequest('/api/admin/wheel/control', {
                          method: 'PUT',
                          body: JSON.stringify({ mode: wheelControlDraft }),
                        }),
                      'تم حفظ وتطبيق برمجة توقف العجلة بنجاح.'
                    )
                  }
                  className="min-h-[38px] rounded-lg bg-[#38BDF8] px-5 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
                >
                  تطبيق التوقف المختار
                </button>
              </div>
            </div>

            {/* Add New Wheel Gift Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  const createdLabel = segLabel.trim();
                  const shouldActivate = segActivateStop;
                  await apiRequest('/api/admin/wheel/segments', {
                    method: 'POST',
                    body: JSON.stringify({
                      label: createdLabel,
                      coinReward: segCoins,
                      spinsReward: segSpins,
                      weight: segWeight,
                      imageUrl: segImageUrl,
                      activateStopMode: shouldActivate,
                    }),
                  });
                  setSegLabel('');
                  setSegCoins('0');
                  setSegSpins('0');
                  setSegActivateStop(false);
                }, segActivateStop ? 'تمت إضافة الهدية وتفعيل خيار التوقف عندها فوراً.' : 'تمت إضافة الهدية الجديدة وإنشاء خيار التوقف لها في العجلة.');
              }}
              className="rounded-xl border border-sky-300/15 bg-[#082240]/55 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#38BDF8]">إضافة هدية جديدة إلى عجلة قيصر</p>
                <span className="text-[11px] text-[#8DB2CF]">
                  يتم تلقائياً إنشاء زر «توقف عند الهدية فقط» في لوحة التحكم أعلاه فور الإضافة
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                <input
                  type="text"
                  required
                  value={segLabel}
                  onChange={(e) => setSegLabel(e.target.value)}
                  placeholder="اسم الهدية الجديدة"
                  className="sm:col-span-2 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <input
                  type="number"
                  min="0"
                  value={segCoins}
                  onChange={(e) => setSegCoins(e.target.value)}
                  placeholder="الكوينز"
                  title="مكافأة الكوينز (اتركه 0 للجوائز المادية)"
                  className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                />
                <input
                  type="number"
                  min="0"
                  value={segSpins}
                  onChange={(e) => setSegSpins(e.target.value)}
                  placeholder="الفرص"
                  title="مكافأة فرص العجلة"
                  className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                />
                <input
                  type="number"
                  min="1"
                  value={segWeight}
                  onChange={(e) => setSegWeight(e.target.value)}
                  placeholder="الوزن الاحتمالي"
                  title="الوزن الاحتمالي"
                  className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                />
                <button
                  type="submit"
                  className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة الهدية</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <img
                  src={segImageUrl}
                  alt="معاينة صورة الهدية"
                  referrerPolicy="no-referrer"
                  className="h-10 w-12 rounded-md border border-[#38BDF8]/35 object-cover"
                />
                <select
                  value={segImageUrl.startsWith('data:image/') ? '__custom__' : segImageUrl}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setSegImageUrl(e.target.value);
                    }
                  }}
                  className="min-w-[220px] flex-1 sm:flex-none rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-xs text-[#F0F8FF]"
                >
                  {segImageUrl.startsWith('data:image/') && (
                    <option value="__custom__">صورة مرفوعة من جهازك</option>
                  )}
                  {WHEEL_IMAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300/25 bg-[#0C2F54]/80 px-3 py-2 text-xs font-bold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>أو ارفع صورة من جهازك</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const dataUri = await compressPrizeImageFile(file);
                        setSegImageUrl(dataUri);
                      } catch (err) {
                        setFeedback({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'تعذر تحميل الصورة.',
                        });
                      }
                    }}
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#C8E1F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={segActivateStop}
                    onChange={(e) => setSegActivateStop(e.target.checked)}
                    className="accent-[#38BDF8]"
                  />
                  <span>تفعيل التوقف عند هذه الهدية فوراً بعد الإضافة</span>
                </label>
              </div>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                  <tr>
                    <th className="px-3 py-2">الصورة</th>
                    <th className="px-3 py-2">العنوان</th>
                    <th className="px-3 py-2">الكوينز</th>
                    <th className="px-3 py-2">الفرص</th>
                    <th className="px-3 py-2">الوزن</th>
                    <th className="px-3 py-2">الحالة</th>
                    <th className="px-3 py-2">التحكم بالتوقف</th>
                    <th className="px-3 py-2">تعديل / حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-300/10">
                  {dashboard.wheelSegments.map((s) => {
                    const activeMode = dashboard.wheelControlMode || 'safe_pool';
                    const isMotoSeg = /موتور|متور|دراجة\s*نارية/i.test(s.label);
                    const isScreenSeg = /شاشة|شاشه|تلفاز|تلفزيون/i.test(s.label);
                    const isLaptopSeg = /لابتوب|لاب\s*توب|حاسوب|كمبيوتر/i.test(s.label);
                    const isPhoneSeg = /هاتف|شاومي|موبايل|جوال|xiaomi/i.test(s.label);
                    const isDollarSeg = /دولار|\$|usd/i.test(s.label);
                    const isLockedHere =
                      s.is_active === 1 &&
                      (activeMode === String(s.id) ||
                        (activeMode === 'better_luck' && /حظ\s*أوفر/i.test(s.label)) ||
                        (activeMode === 'motorcycle' && isMotoSeg) ||
                        (activeMode === 'screen' && isScreenSeg) ||
                        (activeMode === 'laptop' && isLaptopSeg) ||
                        (activeMode === 'phone' && isPhoneSeg) ||
                        (activeMode === 'dollar' && isDollarSeg));

                    if (editingSegId === s.id) {
                      return (
                        <tr key={s.id} className="bg-[#0F3963]/55">
                          <td className="px-3 py-2.5 align-top">
                            <div className="space-y-1.5">
                              <img
                                src={editSegImageUrl || WHEEL_IMAGE_OPTIONS[0].value}
                                alt={editSegLabel}
                                referrerPolicy="no-referrer"
                                className="h-10 w-12 rounded-md border border-[#38BDF8]/40 object-cover"
                              />
                              <select
                                value={
                                  editSegImageUrl.startsWith('data:image/')
                                    ? '__custom__'
                                    : editSegImageUrl
                                }
                                onChange={(e) => {
                                  if (e.target.value !== '__custom__') {
                                    setEditSegImageUrl(e.target.value);
                                  }
                                }}
                                className="w-36 rounded border border-sky-300/20 bg-[#082240]/90 px-2 py-1 text-[11px] text-[#F0F8FF]"
                              >
                                {editSegImageUrl.startsWith('data:image/') && (
                                  <option value="__custom__">صورة مخصصة</option>
                                )}
                                {WHEEL_IMAGE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <label className="inline-flex items-center gap-1 rounded border border-sky-300/25 bg-[#082240] px-2 py-1 text-[11px] text-[#BAE6FD] cursor-pointer">
                                <Upload className="h-3 w-3" />
                                <span>تغيير الصورة</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!file) return;
                                    try {
                                      const dataUri = await compressPrizeImageFile(file);
                                      setEditSegImageUrl(dataUri);
                                    } catch (err) {
                                      setFeedback({
                                        type: 'err',
                                        text:
                                          err instanceof Error ? err.message : 'تعذر تحميل الصورة.',
                                      });
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="text"
                              value={editSegLabel}
                              onChange={(e) => setEditSegLabel(e.target.value)}
                              className="w-36 rounded border border-sky-300/25 bg-[#082240]/90 px-2.5 py-1.5 text-xs text-[#F0F8FF]"
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="number"
                              min="0"
                              value={editSegCoins}
                              onChange={(e) => setEditSegCoins(e.target.value)}
                              className="w-20 rounded border border-sky-300/25 bg-[#082240]/90 px-2 py-1.5 font-mono-num text-xs text-[#F0F8FF]"
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="number"
                              min="0"
                              value={editSegSpins}
                              onChange={(e) => setEditSegSpins(e.target.value)}
                              className="w-16 rounded border border-sky-300/25 bg-[#082240]/90 px-2 py-1.5 font-mono-num text-xs text-[#F0F8FF]"
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="number"
                              min="1"
                              value={editSegWeight}
                              onChange={(e) => setEditSegWeight(e.target.value)}
                              className="w-16 rounded border border-sky-300/25 bg-[#082240]/90 px-2 py-1.5 font-mono-num text-xs text-[#F0F8FF]"
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <label className="inline-flex items-center gap-1.5 text-xs text-[#F0F8FF] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editSegActive}
                                onChange={(e) => setEditSegActive(e.target.checked)}
                                className="accent-[#38BDF8]"
                              />
                              <span>{editSegActive ? 'مفعلة' : 'معطلة'}</span>
                            </label>
                          </td>
                          <td className="px-3 py-2.5 align-top text-xs text-[#8DB2CF]">—</td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(async () => {
                                    await apiRequest(`/api/admin/wheel/segments/${s.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({
                                        label: editSegLabel,
                                        coinReward: editSegCoins,
                                        spinsReward: editSegSpins,
                                        weight: editSegWeight,
                                        isActive: editSegActive,
                                        imageUrl: editSegImageUrl,
                                      }),
                                    });
                                    setEditingSegId(null);
                                  }, `تم حفظ تعديلات الهدية: ${editSegLabel}`)
                                }
                                className="inline-flex items-center gap-1 rounded bg-[#38BDF8] px-2.5 py-1 text-xs font-bold text-[#041220] cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>حفظ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSegId(null)}
                                className="inline-flex items-center gap-1 rounded border border-sky-300/25 px-2 py-1 text-xs text-[#C8E1F5] cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>إلغاء</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={s.id}>
                        <td className="px-3 py-2">
                          <img
                            src={s.image_url || WHEEL_IMAGE_OPTIONS[0].value}
                            alt={s.label}
                            referrerPolicy="no-referrer"
                            className="h-9 w-11 rounded-md border border-[#38BDF8]/30 object-cover"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-[#F0F8FF]">{s.label}</td>
                        <td className="px-3 py-2.5 font-mono-num text-[#38BDF8]">{s.coin_reward}</td>
                        <td className="px-3 py-2.5 font-mono-num">{s.spins_reward}</td>
                        <td className="px-3 py-2.5 font-mono-num">{s.weight}</td>
                        <td className="px-3 py-2.5 text-xs">
                          <span
                            className={
                              s.is_active === 1 ? 'text-emerald-300 font-bold' : 'text-amber-300'
                            }
                          >
                            {s.is_active === 1 ? 'مفعلة' : 'معطلة'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {s.is_active === 1 ? (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiRequest('/api/admin/wheel/control', {
                                      method: 'PUT',
                                      body: JSON.stringify({ mode: String(s.id) }),
                                    }),
                                  `تم تثبيت العجلة لتتوقف دائماً على: ${s.label}`
                                )
                              }
                              className={`rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                                isLockedHere
                                  ? 'bg-[#38BDF8] text-[#041220]'
                                  : 'border border-[#38BDF8]/40 bg-[#082240]/80 text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220]'
                              }`}
                            >
                              {isLockedHere ? 'تتوقف هنا دائماً' : 'إيقاف العجلة هنا'}
                            </button>
                          ) : (
                            <span className="text-xs text-[#7AA3C4]">معطلة</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSegId(s.id);
                                setEditSegLabel(s.label);
                                setEditSegCoins(String(s.coin_reward));
                                setEditSegSpins(String(s.spins_reward));
                                setEditSegWeight(String(s.weight));
                                setEditSegImageUrl(s.image_url || WHEEL_IMAGE_OPTIONS[0].value);
                                setEditSegActive(s.is_active === 1);
                              }}
                              aria-label="تعديل الهدية"
                              className="inline-flex items-center gap-1 rounded border border-sky-300/25 px-2 py-1 text-xs text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiRequest(`/api/admin/wheel/segments/${s.id}`, {
                                      method: 'DELETE',
                                    }),
                                  'تم حذف/تعطيل الهدية من العجلة.'
                                )
                              }
                              aria-label="حذف الخانة"
                              className="text-red-300 hover:text-red-200 cursor-pointer p-1"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Daily & Additional Draws */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <h2 className="text-lg font-bold text-[#F0F8FF]">إدارة قرعة اليوم والسحب الإضافي</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest('/api/admin/draws', {
                    method: 'POST',
                    body: JSON.stringify({
                      title: drawTitle,
                      drawType,
                      prizeTitle: drawPrize,
                      prizeCoins: drawCoins,
                      rules: drawRules,
                    }),
                  });
                  setDrawTitle('');
                  setDrawPrize('');
                }, 'تم إنشاء السحب بنجاح.');
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <input
                type="text"
                required
                value={drawTitle}
                onChange={(e) => setDrawTitle(e.target.value)}
                placeholder="عنوان القرعة أو السحب الإضافي"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <select
                value={drawType}
                onChange={(e) => setDrawType(e.target.value as 'daily' | 'additional')}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              >
                <option value="daily">قرعة يومية</option>
                <option value="additional">سحب إضافي مستقل</option>
              </select>
              <input
                type="text"
                required
                value={drawPrize}
                onChange={(e) => setDrawPrize(e.target.value)}
                placeholder="وصف الجائزة"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  value={drawCoins}
                  onChange={(e) => setDrawCoins(e.target.value)}
                  placeholder="كوينز الجائزة"
                  className="w-28 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                />
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                >
                  إنشاء السحب
                </button>
              </div>
              <input
                type="text"
                value={drawRules}
                onChange={(e) => setDrawRules(e.target.value)}
                placeholder="قواعد المشاركة المعلنة"
                className="sm:col-span-2 lg:col-span-4 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
            </form>

            <div className="divide-y divide-sky-300/15">
              {dashboard.draws.map((d) => (
                <div
                  key={d.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#F0F8FF]">
                      {d.title} ({d.draw_type === 'additional' ? 'سحب إضافي' : 'قرعة يومية'})
                    </p>
                    <p className="text-xs text-[#8DB2CF]">
                      الجائزة: {d.prize_title} · المشاركون: {d.entry_count} · الحالة:{' '}
                      {d.status === 'open' ? 'مفتوح' : `مكتمل (${d.winner_username || '—'})`}
                    </p>
                  </div>
                  {d.status === 'open' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () =>
                              apiRequest(`/api/admin/draws/${d.id}/execute`, {
                                method: 'POST',
                              }),
                            'تم تنفيذ السحب العشوائي وتوثيق الفائز.'
                          )
                        }
                        className="min-h-[38px] rounded-lg bg-[#38BDF8] px-4 py-1.5 text-xs font-bold text-[#041220] cursor-pointer whitespace-nowrap"
                      >
                        إجراء السحب العشوائي الآن
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRaffleSourceMode('draw');
                          setRaffleSourceId(String(d.id));
                          setRaffleEventTitle(d.title);
                          setRafflePrizeTitle(d.prize_title);
                          setRaffleCoins(String(d.prize_coins));
                          setRaffleResult(null);
                          setActiveTab('contests');
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#082240] px-3.5 py-1.5 text-xs font-bold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer whitespace-nowrap"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        <span>سحب القرعة متعدد الفائزين</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Lotto Management (Open Permissions) */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#F0F8FF]">إدارة جولات لوتو قيصر والتحكم بالأرقام الفائزة</h2>
                <p className="mt-0.5 text-xs text-[#8DB2CF]">
                  حدد الأرقام الفائزة التي يتوقف عندها السحب تلقائياً أو اتركه على السحب العشوائي — مفتوح الصلاحيات لجميع المشرفين والمدراء.
                </p>
              </div>
              <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                مفتوح الصلاحيات
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest('/api/admin/lotto', {
                    method: 'POST',
                    body: JSON.stringify({
                      title: lottoTitle,
                      jackpotDescription: lottoDesc,
                    }),
                  });
                  setLottoTitle('');
                }, 'تم فتح جولة لوتو جديدة.');
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input
                type="text"
                required
                value={lottoTitle}
                onChange={(e) => setLottoTitle(e.target.value)}
                placeholder="عنوان الجولة الجديدة"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <input
                type="text"
                value={lottoDesc}
                onChange={(e) => setLottoDesc(e.target.value)}
                placeholder="وصف الجائزة"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
              >
                فتح جولة لوتو جديدة
              </button>
            </form>

            <div className="space-y-4">
              {dashboard.lottoRounds.map((r) => {
                const maxNum = r.max_number || 36;
                const pickCnt = r.pick_count || 6;
                const savedPreset = Array.isArray(r.presetWinningNumbers) ? r.presetWinningNumbers : null;
                const draftNumbers = lottoPresetDrafts[r.id] ?? savedPreset ?? [];
                const completedNums: number[] = (() => {
                  if (!r.winning_numbers) return [];
                  try {
                    const parsed = JSON.parse(r.winning_numbers);
                    return Array.isArray(parsed) ? parsed : [];
                  } catch {
                    return [];
                  }
                })();

                const toggleDraftNumber = (num: number) => {
                  const curr = lottoPresetDrafts[r.id] ?? savedPreset ?? [];
                  if (curr.includes(num)) {
                    setLottoPresetDrafts({
                      ...lottoPresetDrafts,
                      [r.id]: curr.filter((n) => n !== num),
                    });
                  } else if (curr.length < pickCnt) {
                    setLottoPresetDrafts({
                      ...lottoPresetDrafts,
                      [r.id]: [...curr, num].sort((a, b) => a - b),
                    });
                  }
                };

                const fillRandomDraft = () => {
                  const pool = Array.from({ length: maxNum }, (_, idx) => idx + 1);
                  const chosen: number[] = [];
                  while (chosen.length < pickCnt && pool.length > 0) {
                    const idx = Math.floor(Math.random() * pool.length);
                    chosen.push(pool[idx]);
                    pool.splice(idx, 1);
                  }
                  setLottoPresetDrafts({
                    ...lottoPresetDrafts,
                    [r.id]: chosen.sort((a, b) => a - b),
                  });
                };

                const applyManualInput = () => {
                  const raw = lottoManualInput[r.id] || '';
                  const normalized = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
                  const matches = normalized.match(/\d+/g) || [];
                  const nums = Array.from(
                    new Set(matches.map((m) => Number.parseInt(m, 10)).filter((n) => n >= 1 && n <= maxNum))
                  ).slice(0, pickCnt);
                  if (nums.length !== pickCnt) {
                    setFeedback({
                      type: 'err',
                      text: `يرجى إدخال ${pickCnt} أرقام مختلفة بين 1 و ${maxNum} مفصولة بمسافة أو فاصلة.`,
                    });
                    return;
                  }
                  setFeedback(null);
                  setLottoPresetDrafts({
                    ...lottoPresetDrafts,
                    [r.id]: nums.sort((a, b) => a - b),
                  });
                };

                return (
                  <div
                    key={r.id}
                    className="rounded-xl border border-sky-300/20 bg-[#082240]/65 p-4 space-y-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-bold text-[#F0F8FF]">
                          الجولة #{r.round_number} — {r.title}
                        </p>
                        <p className="font-mono-num text-xs text-[#8DB2CF]">
                          التذاكر: {r.ticket_count} · النطاق: 1–{maxNum} (اختيار {pickCnt} أرقام) ·{' '}
                          {r.status === 'open' ? 'مفتوحة للسحب' : 'مكتملة'}
                        </p>
                      </div>

                      {r.status === 'open' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                              savedPreset
                                ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                : 'border border-sky-300/25 bg-[#0C2F54] text-[#BAE6FD]'
                            }`}
                          >
                            {savedPreset
                              ? `مضبوط للتوقف عند: [${savedPreset.join(' - ')}]`
                              : 'الوضع العشوائي التلقائي'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(async () => {
                                const res = await apiRequest<{
                                  winningNumbers: number[];
                                  winnersCount: number;
                                  mode: 'programmed' | 'random';
                                }>(`/api/admin/lotto/${r.id}/execute`, {
                                  method: 'POST',
                                  body: JSON.stringify(
                                    draftNumbers.length === pickCnt ? { winningNumbers: draftNumbers } : {}
                                  ),
                                });
                                return `تم سحب لوتو قيصر (${res.mode === 'programmed' ? 'على الأرقام المحددة' : 'عشوائياً'}): [${res.winningNumbers.join(' - ')}] · الفائزون: ${res.winnersCount}`;
                              }, 'تم سحب أرقام لوتو قيصر وتوزيع الجوائز.')
                            }
                            className="min-h-[38px] rounded-lg bg-[#38BDF8] px-4 py-1.5 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
                          >
                            {draftNumbers.length === pickCnt
                              ? 'تنفيذ السحب والتوقف عند الأرقام المحددة'
                              : 'سحب الأرقام وتحديد الفائزين'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                          {completedNums.map((num) => (
                            <span
                              key={num}
                              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#38BDF8]/60 bg-[#0C2F54] font-mono-num text-xs font-bold text-[#BAE6FD]"
                            >
                              {num}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {r.status === 'open' && (
                      <div className="rounded-xl border border-[#38BDF8]/35 bg-[#0C2F54]/75 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#38BDF8]">
                              اختيار الأرقام الفائزة والتوقف عندها أثناء السحب (مفتوح الصلاحيات)
                            </p>
                            <p className="text-[11px] text-[#A7C8E2]">
                              اختر {pickCnt} أرقام من الشبكة أو أدخلها يدوياً لتتوقف عليها نتيجة السحب بدقة عند التنفيذ.
                            </p>
                          </div>
                          <span className="font-mono-num text-xs font-bold text-[#BAE6FD]">
                            المختار: {draftNumbers.length} / {pickCnt}
                          </span>
                        </div>

                        <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-1.5" dir="ltr">
                          {Array.from({ length: maxNum }, (_, idx) => idx + 1).map((num) => {
                            const isPicked = draftNumbers.includes(num);
                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() => toggleDraftNumber(num)}
                                className={`min-h-[36px] rounded-lg border font-mono-num text-xs font-bold transition-colors cursor-pointer ${
                                  isPicked
                                    ? 'border-emerald-300 bg-emerald-400 text-[#041220] shadow-sm shadow-emerald-400/25'
                                    : 'border-sky-300/20 bg-[#082240]/85 text-[#D7ECFC] hover:border-[#38BDF8]'
                                }`}
                              >
                                {num}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-300/15 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={lottoManualInput[r.id] ?? ''}
                              onChange={(e) =>
                                setLottoManualInput({ ...lottoManualInput, [r.id]: e.target.value })
                              }
                              placeholder="مثال: 3, 7, 14, 21, 28, 35"
                              className="w-48 rounded-lg border border-sky-300/20 bg-[#082240]/85 px-3 py-1.5 text-xs font-mono-num text-[#F0F8FF]"
                            />
                            <button
                              type="button"
                              onClick={applyManualInput}
                              className="min-h-[34px] rounded-lg border border-sky-300/25 bg-[#082240] px-3 py-1 text-xs font-semibold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
                            >
                              تطبيق الأرقام
                            </button>
                            <button
                              type="button"
                              onClick={fillRandomDraft}
                              className="inline-flex items-center gap-1.5 min-h-[34px] rounded-lg border border-sky-300/25 bg-[#082240] px-3 py-1 text-xs font-semibold text-[#E0F2FE] hover:border-[#38BDF8] cursor-pointer"
                            >
                              <Shuffle className="h-3.5 w-3.5 text-[#38BDF8]" />
                              <span>اختيار عشوائي سريع</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={draftNumbers.length !== pickCnt}
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiRequest(`/api/admin/lotto/${r.id}/preset-numbers`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ numbers: draftNumbers }),
                                    }),
                                  `تم تثبيت الأرقام الفائزة [${draftNumbers.join(' - ')}] للتوقف عندها أثناء سحب الجولة #${r.round_number}.`
                                )
                              }
                              className="min-h-[36px] rounded-lg bg-emerald-400 px-4 py-1.5 text-xs font-bold text-[#041220] hover:bg-emerald-300 disabled:opacity-45 cursor-pointer"
                            >
                              حفظ وتثبيت الأرقام الفائزة
                            </button>
                            {(savedPreset || draftNumbers.length > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextDrafts = { ...lottoPresetDrafts };
                                  delete nextDrafts[r.id];
                                  setLottoPresetDrafts(nextDrafts);
                                  if (savedPreset) {
                                    runAction(
                                      () =>
                                        apiRequest(`/api/admin/lotto/${r.id}/preset-numbers`, {
                                          method: 'PUT',
                                          body: JSON.stringify({ numbers: null }),
                                        }),
                                      `تمت إعادة الجولة #${r.round_number} إلى السحب العشوائي التلقائي.`
                                    );
                                  }
                                }}
                                className="min-h-[36px] rounded-lg border border-sky-300/25 bg-[#082240] px-3 py-1.5 text-xs font-semibold text-[#C8E1F5] hover:bg-sky-300/10 cursor-pointer"
                              >
                                إعادة للوضع العشوائي
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Caesar TV Channels Management */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Tv className="h-5 w-5 text-[#38BDF8]" />
                <div>
                  <h2 className="text-lg font-bold text-[#F0F8FF]">إدارة قنوات قيصر TV (البث الفضائي)</h2>
                  <p className="text-xs text-[#8DB2CF]">
                    أضف قنوات فضائية جديدة بصيغة HLS (.m3u8) أو حدّث دليل القنوات العربية والعالمية المباشر.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  runAction(
                    () => apiRequest('/api/admin/tv/refresh', { method: 'POST' }),
                    'تم تحديث دليل القنوات الفضائية بنجاح.'
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-sky-300/25 bg-[#082240] px-3.5 py-1.5 text-xs font-bold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>تحديث دليل القنوات</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest('/api/admin/tv/channels', {
                    method: 'POST',
                    body: JSON.stringify({
                      name: tvName,
                      category: tvCategory,
                      streamUrl: tvStreamUrl,
                      logoUrl: tvLogoUrl,
                      isFeatured: tvFeatured,
                    }),
                  });
                  setTvName('');
                  setTvStreamUrl('');
                  setTvLogoUrl('');
                }, 'تمت إضافة القناة إلى قيصر TV.');
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
            >
              <input
                type="text"
                required
                value={tvName}
                onChange={(e) => setTvName(e.target.value)}
                placeholder="اسم القناة (مثال: قناة الشام)"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <select
                value={tvCategory}
                onChange={(e) => setTvCategory(e.target.value)}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              >
                <option value="news">أخبار</option>
                <option value="sports">رياضة</option>
                <option value="movies">أفلام</option>
                <option value="series">مسلسلات ودراما</option>
                <option value="kids">أطفال</option>
                <option value="documentary">وثائقيات</option>
                <option value="religious">دينية</option>
                <option value="music">موسيقى</option>
                <option value="general">عامة</option>
              </select>
              <input
                type="url"
                required
                dir="ltr"
                value={tvStreamUrl}
                onChange={(e) => setTvStreamUrl(e.target.value)}
                placeholder="https://.../playlist.m3u8"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm font-mono-num text-[#F0F8FF]"
              />
              <input
                type="url"
                dir="ltr"
                value={tvLogoUrl}
                onChange={(e) => setTvLogoUrl(e.target.value)}
                placeholder="رابط الشعار (اختياري)"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm font-mono-num text-[#F0F8FF]"
              />
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-[#C8E1F5] cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={tvFeatured}
                    onChange={(e) => setTvFeatured(e.target.checked)}
                    className="accent-[#38BDF8]"
                  />
                  <span>مميزة</span>
                </label>
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                >
                  إضافة قناة
                </button>
              </div>
            </form>

            {(dashboard.tvChannels || []).length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {(dashboard.tvChannels || []).map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-sky-300/15 bg-[#082240]/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#F0F8FF] truncate">{ch.name}</p>
                      <p className="text-[11px] text-[#8DB2CF] truncate" dir="ltr">
                        {ch.category} · {ch.stream_url}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => apiRequest(`/api/admin/tv/channels/${ch.id}`, { method: 'DELETE' }),
                          `تم حذف القناة «${ch.name}».`
                        )
                      }
                      aria-label={`حذف ${ch.name}`}
                      className="text-red-300 hover:text-red-200 p-1 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Caesar TV VOD Movies & Series Management */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Film className="h-5 w-5 text-[#38BDF8]" />
              <div>
                <h2 className="text-lg font-bold text-[#F0F8FF]">
                  إدارة مكتبة الأفلام والمسلسلات (عربية · أجنبية · مدبلجة)
                </h2>
                <p className="text-xs text-[#8DB2CF]">
                  أضف أفلاماً أو مسلسلات جديدة إلى مكتبة قيصر TV السينمائية برابط MP4 أو HLS (.m3u8).
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest('/api/admin/tv/vod', {
                    method: 'POST',
                    body: JSON.stringify({
                      titleAr: vodTitleAr,
                      kind: vodKind,
                      origin: vodOrigin,
                      genre: vodGenre,
                      quality: vodQuality,
                      streamUrl: vodStreamUrl,
                      synopsis: vodSynopsis,
                      isFeatured: true,
                    }),
                  });
                  setVodTitleAr('');
                  setVodStreamUrl('');
                  setVodSynopsis('');
                }, 'تمت إضافة العمل إلى مكتبة قيصر TV بنجاح.');
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <input
                type="text"
                required
                value={vodTitleAr}
                onChange={(e) => setVodTitleAr(e.target.value)}
                placeholder="اسم الفيلم أو المسلسل"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <select
                value={vodKind}
                onChange={(e) => setVodKind(e.target.value as 'movie' | 'series')}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              >
                <option value="movie">فيلم</option>
                <option value="series">مسلسل</option>
              </select>
              <select
                value={vodOrigin}
                onChange={(e) => setVodOrigin(e.target.value as 'arabic' | 'foreign' | 'dubbed')}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              >
                <option value="arabic">عربي</option>
                <option value="foreign">أجنبي مترجم</option>
                <option value="dubbed">مدبلج للعربية</option>
              </select>
              <select
                value={vodGenre}
                onChange={(e) => setVodGenre(e.target.value)}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              >
                <option value="drama">دراما</option>
                <option value="action">أكشن وإثارة</option>
                <option value="scifi">خيال علمي</option>
                <option value="history">تاريخي وملحمي</option>
                <option value="thriller">غموض وجريمة</option>
                <option value="comedy">كوميديا</option>
                <option value="family">عائلي وأنيميشن</option>
                <option value="documentary">وثائقي</option>
              </select>
              <select
                value={vodQuality}
                onChange={(e) => setVodQuality(e.target.value)}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              >
                <option value="4K UHD">4K UHD</option>
                <option value="1080p FHD">1080p FHD</option>
                <option value="HD">HD</option>
              </select>
              <input
                type="url"
                required
                dir="ltr"
                value={vodStreamUrl}
                onChange={(e) => setVodStreamUrl(e.target.value)}
                placeholder="https://.../movie.mp4 أو .m3u8"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm font-mono-num text-[#F0F8FF]"
              />
              <input
                type="text"
                value={vodSynopsis}
                onChange={(e) => setVodSynopsis(e.target.value)}
                placeholder="نبذة مختصرة عن القصة (اختياري)"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
              >
                إضافة إلى المكتبة
              </button>
            </form>

            {(dashboard.vodTitles || []).length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {(dashboard.vodTitles || []).map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-sky-300/15 bg-[#082240]/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#F0F8FF] truncate">{v.title_ar}</p>
                      <p className="text-[11px] text-[#8DB2CF] truncate">
                        {v.kind === 'series' ? 'مسلسل' : 'فيلم'} · {v.origin_label} · {v.genre_label} · {v.quality}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => apiRequest(`/api/admin/tv/vod/${v.id}`, { method: 'DELETE' }),
                          `تم حذف «${v.title_ar}» من المكتبة.`
                        )
                      }
                      aria-label={`حذف ${v.title_ar}`}
                      className="text-red-300 hover:text-red-200 p-1 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* FALLBACK OPEN-PERMISSIONS TAB FOR LOTTO WHEN SUPERVISOR LACKS FULL GAMES TAB */}
      {activeTab === 'lotto' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#F0F8FF]">التحكم بأرقام لوتو قيصر الفائزة</h2>
                <p className="mt-0.5 text-xs text-[#8DB2CF]">
                  قسم مفتوح الصلاحيات لاختيار الأرقام الفائزة وتثبيتها للتوقف عندها أثناء تنفيذ سحب لوتو قيصر.
                </p>
              </div>
              <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                مفتوح الصلاحيات
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest('/api/admin/lotto', {
                    method: 'POST',
                    body: JSON.stringify({
                      title: lottoTitle,
                      jackpotDescription: lottoDesc,
                    }),
                  });
                  setLottoTitle('');
                }, 'تم فتح جولة لوتو جديدة.');
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input
                type="text"
                required
                value={lottoTitle}
                onChange={(e) => setLottoTitle(e.target.value)}
                placeholder="عنوان الجولة الجديدة"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <input
                type="text"
                value={lottoDesc}
                onChange={(e) => setLottoDesc(e.target.value)}
                placeholder="وصف الجائزة"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
              >
                فتح جولة لوتو جديدة
              </button>
            </form>

            <div className="space-y-4">
              {dashboard.lottoRounds.map((r) => {
                const maxNum = r.max_number || 36;
                const pickCnt = r.pick_count || 6;
                const savedPreset = Array.isArray(r.presetWinningNumbers) ? r.presetWinningNumbers : null;
                const draftNumbers = lottoPresetDrafts[r.id] ?? savedPreset ?? [];
                const completedNums: number[] = (() => {
                  if (!r.winning_numbers) return [];
                  try {
                    const parsed = JSON.parse(r.winning_numbers);
                    return Array.isArray(parsed) ? parsed : [];
                  } catch {
                    return [];
                  }
                })();

                const toggleDraftNumber = (num: number) => {
                  const curr = lottoPresetDrafts[r.id] ?? savedPreset ?? [];
                  if (curr.includes(num)) {
                    setLottoPresetDrafts({
                      ...lottoPresetDrafts,
                      [r.id]: curr.filter((n) => n !== num),
                    });
                  } else if (curr.length < pickCnt) {
                    setLottoPresetDrafts({
                      ...lottoPresetDrafts,
                      [r.id]: [...curr, num].sort((a, b) => a - b),
                    });
                  }
                };

                const fillRandomDraft = () => {
                  const pool = Array.from({ length: maxNum }, (_, idx) => idx + 1);
                  const chosen: number[] = [];
                  while (chosen.length < pickCnt && pool.length > 0) {
                    const idx = Math.floor(Math.random() * pool.length);
                    chosen.push(pool[idx]);
                    pool.splice(idx, 1);
                  }
                  setLottoPresetDrafts({
                    ...lottoPresetDrafts,
                    [r.id]: chosen.sort((a, b) => a - b),
                  });
                };

                const applyManualInput = () => {
                  const raw = lottoManualInput[r.id] || '';
                  const normalized = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
                  const matches = normalized.match(/\d+/g) || [];
                  const nums = Array.from(
                    new Set(matches.map((m) => Number.parseInt(m, 10)).filter((n) => n >= 1 && n <= maxNum))
                  ).slice(0, pickCnt);
                  if (nums.length !== pickCnt) {
                    setFeedback({
                      type: 'err',
                      text: `يرجى إدخال ${pickCnt} أرقام مختلفة بين 1 و ${maxNum} مفصولة بمسافة أو فاصلة.`,
                    });
                    return;
                  }
                  setFeedback(null);
                  setLottoPresetDrafts({
                    ...lottoPresetDrafts,
                    [r.id]: nums.sort((a, b) => a - b),
                  });
                };

                return (
                  <div
                    key={r.id}
                    className="rounded-xl border border-sky-300/20 bg-[#082240]/65 p-4 space-y-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-bold text-[#F0F8FF]">
                          الجولة #{r.round_number} — {r.title}
                        </p>
                        <p className="font-mono-num text-xs text-[#8DB2CF]">
                          التذاكر: {r.ticket_count} · النطاق: 1–{maxNum} (اختيار {pickCnt} أرقام) ·{' '}
                          {r.status === 'open' ? 'مفتوحة للسحب' : 'مكتملة'}
                        </p>
                      </div>

                      {r.status === 'open' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                              savedPreset
                                ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                : 'border border-sky-300/25 bg-[#0C2F54] text-[#BAE6FD]'
                            }`}
                          >
                            {savedPreset
                              ? `مضبوط للتوقف عند: [${savedPreset.join(' - ')}]`
                              : 'الوضع العشوائي التلقائي'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(async () => {
                                const res = await apiRequest<{
                                  winningNumbers: number[];
                                  winnersCount: number;
                                  mode: 'programmed' | 'random';
                                }>(`/api/admin/lotto/${r.id}/execute`, {
                                  method: 'POST',
                                  body: JSON.stringify(
                                    draftNumbers.length === pickCnt ? { winningNumbers: draftNumbers } : {}
                                  ),
                                });
                                return `تم سحب لوتو قيصر (${res.mode === 'programmed' ? 'على الأرقام المحددة' : 'عشوائياً'}): [${res.winningNumbers.join(' - ')}] · الفائزون: ${res.winnersCount}`;
                              }, 'تم سحب أرقام لوتو قيصر وتوزيع الجوائز.')
                            }
                            className="min-h-[38px] rounded-lg bg-[#38BDF8] px-4 py-1.5 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
                          >
                            {draftNumbers.length === pickCnt
                              ? 'تنفيذ السحب والتوقف عند الأرقام المحددة'
                              : 'سحب الأرقام وتحديد الفائزين'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                          {completedNums.map((num) => (
                            <span
                              key={num}
                              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#38BDF8]/60 bg-[#0C2F54] font-mono-num text-xs font-bold text-[#BAE6FD]"
                            >
                              {num}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {r.status === 'open' && (
                      <div className="rounded-xl border border-[#38BDF8]/35 bg-[#0C2F54]/75 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#38BDF8]">
                              اختيار الأرقام الفائزة والتوقف عندها أثناء السحب (مفتوح الصلاحيات)
                            </p>
                            <p className="text-[11px] text-[#A7C8E2]">
                              اختر {pickCnt} أرقام من الشبكة أو أدخلها يدوياً لتتوقف عليها نتيجة السحب بدقة عند التنفيذ.
                            </p>
                          </div>
                          <span className="font-mono-num text-xs font-bold text-[#BAE6FD]">
                            المختار: {draftNumbers.length} / {pickCnt}
                          </span>
                        </div>

                        <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-1.5" dir="ltr">
                          {Array.from({ length: maxNum }, (_, idx) => idx + 1).map((num) => {
                            const isPicked = draftNumbers.includes(num);
                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() => toggleDraftNumber(num)}
                                className={`min-h-[36px] rounded-lg border font-mono-num text-xs font-bold transition-colors cursor-pointer ${
                                  isPicked
                                    ? 'border-emerald-300 bg-emerald-400 text-[#041220] shadow-sm shadow-emerald-400/25'
                                    : 'border-sky-300/20 bg-[#082240]/85 text-[#D7ECFC] hover:border-[#38BDF8]'
                                }`}
                              >
                                {num}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-300/15 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={lottoManualInput[r.id] ?? ''}
                              onChange={(e) =>
                                setLottoManualInput({ ...lottoManualInput, [r.id]: e.target.value })
                              }
                              placeholder="مثال: 3, 7, 14, 21, 28, 35"
                              className="w-48 rounded-lg border border-sky-300/20 bg-[#082240]/85 px-3 py-1.5 text-xs font-mono-num text-[#F0F8FF]"
                            />
                            <button
                              type="button"
                              onClick={applyManualInput}
                              className="min-h-[34px] rounded-lg border border-sky-300/25 bg-[#082240] px-3 py-1 text-xs font-semibold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
                            >
                              تطبيق الأرقام
                            </button>
                            <button
                              type="button"
                              onClick={fillRandomDraft}
                              className="inline-flex items-center gap-1.5 min-h-[34px] rounded-lg border border-sky-300/25 bg-[#082240] px-3 py-1 text-xs font-semibold text-[#E0F2FE] hover:border-[#38BDF8] cursor-pointer"
                            >
                              <Shuffle className="h-3.5 w-3.5 text-[#38BDF8]" />
                              <span>اختيار عشوائي سريع</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={draftNumbers.length !== pickCnt}
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiRequest(`/api/admin/lotto/${r.id}/preset-numbers`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ numbers: draftNumbers }),
                                    }),
                                  `تم تثبيت الأرقام الفائزة [${draftNumbers.join(' - ')}] للتوقف عندها أثناء سحب الجولة #${r.round_number}.`
                                )
                              }
                              className="min-h-[36px] rounded-lg bg-emerald-400 px-4 py-1.5 text-xs font-bold text-[#041220] hover:bg-emerald-300 disabled:opacity-45 cursor-pointer"
                            >
                              حفظ وتثبيت الأرقام الفائزة
                            </button>
                            {(savedPreset || draftNumbers.length > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextDrafts = { ...lottoPresetDrafts };
                                  delete nextDrafts[r.id];
                                  setLottoPresetDrafts(nextDrafts);
                                  if (savedPreset) {
                                    runAction(
                                      () =>
                                        apiRequest(`/api/admin/lotto/${r.id}/preset-numbers`, {
                                          method: 'PUT',
                                          body: JSON.stringify({ numbers: null }),
                                        }),
                                      `تمت إعادة الجولة #${r.round_number} إلى السحب العشوائي التلقائي.`
                                    );
                                  }
                                }}
                                className="min-h-[36px] rounded-lg border border-sky-300/25 bg-[#082240] px-3 py-1.5 text-xs font-semibold text-[#C8E1F5] hover:bg-sky-300/10 cursor-pointer"
                              >
                                إعادة للوضع العشوائي
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: CONTESTS, PRIZES, WINNERS & RAFFLE DRAW */}
      {activeTab === 'contests' && (
        <div className="space-y-8">
          {/* 1. RAFFLE DRAW STUDIO ("سحب القرعة لاختيار الفائزين") */}
          <section className="rounded-xl border border-[#38BDF8]/40 bg-[#0C2F54]/80 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-300/15 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]">
                  <Shuffle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#F0F8FF]">
                    استوديو سحب القرعة واختيار الفائزين
                  </h2>
                  <p className="text-xs text-[#8DB2CF]">
                    اسحب القرعة عشوائياً لاختيار فائز أو عدة فائزين من مسابقة، قرعة، جميع اللاعبين، أو قائمة أسماء مخصصة وتوثيقهم فوراً
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-xs text-[#7DD3FC]">
                اللاعبون النشطون: {dashboard.stats.activePlayers.toLocaleString('en-US')}
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                setRaffleRunning(true);
                setRaffleResult(null);
                try {
                  const effectivePrizeType =
                    rafflePrizeType === '__custom__'
                      ? raffleCustomPrizeType.trim()
                      : rafflePrizeType;
                  const customNames = raffleCustomNamesText
                    .split(/\r?\n|,|،/)
                    .map((n) => n.trim())
                    .filter(Boolean);
                  const res = await apiRequest<{
                    ok: boolean;
                    seedHash: string;
                    eventTitle: string;
                    prizeTitle: string;
                    prizeType: string;
                    coinsAwarded: number;
                    totalPoolCount: number;
                    winners: Array<{
                      id: number;
                      username: string;
                      prizeTitle: string;
                      prizeType: string;
                      coinsAwarded: number;
                    }>;
                  }>('/api/admin/raffle/draw', {
                    method: 'POST',
                    body: JSON.stringify({
                      sourceMode: raffleSourceMode,
                      sourceId: raffleSourceId ? Number(raffleSourceId) : undefined,
                      customNames,
                      eventTitle: raffleEventTitle.trim(),
                      prizeTitle: rafflePrizeTitle.trim(),
                      prizeType: effectivePrizeType,
                      coinsAwarded: Number(raffleCoins || 0),
                      winnerCount: Number(raffleWinnerCount || 1),
                      creditCoins: raffleCreditCoins,
                      fallbackToAllPlayersIfEmpty: raffleFallbackAllPlayers,
                      closeSourceAfterDraw: true,
                    }),
                  });
                  setRaffleResult(res);
                  setFeedback({
                    type: 'ok',
                    text: `تم سحب القرعة بنجاح (${res.seedHash}) واختيار ${res.winners.length} فائز/فائزين وتوثيقهم في السجل.`,
                  });
                  await loadBootstrapAndDashboard();
                  await onRefreshGlobal();
                } catch (err) {
                  setFeedback({
                    type: 'err',
                    text: err instanceof Error ? err.message : 'تعذر إجراء سحب القرعة.',
                  });
                } finally {
                  setRaffleRunning(false);
                }
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">مصدر المشاركين بالقرعة</label>
                  <select
                    value={raffleSourceMode}
                    onChange={(e) => {
                      const mode = e.target.value as
                        | 'all_players'
                        | 'contest'
                        | 'draw'
                        | 'custom_names';
                      setRaffleSourceMode(mode);
                      setRaffleSourceId('');
                      if (mode === 'contest' && dashboard.contests.length > 0) {
                        const first = dashboard.contests[0];
                        setRaffleSourceId(String(first.id));
                        setRaffleEventTitle(first.title);
                        setRafflePrizeTitle(first.prize_description);
                        setRaffleCoins(String(first.prize_coins));
                      } else if (mode === 'draw' && dashboard.draws.length > 0) {
                        const firstD = dashboard.draws[0];
                        setRaffleSourceId(String(firstD.id));
                        setRaffleEventTitle(firstD.title);
                        setRafflePrizeTitle(firstD.prize_title);
                        setRaffleCoins(String(firstD.prize_coins));
                      }
                    }}
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                  >
                    <option value="all_players">جميع اللاعبين النشطين</option>
                    <option value="contest">مشاركو مسابقة محددة</option>
                    <option value="draw">مشاركو قرعة / سحب محدد</option>
                    <option value="custom_names">قائمة أسماء مخصصة (سطر لكل اسم)</option>
                  </select>
                </div>

                {raffleSourceMode === 'contest' && (
                  <div>
                    <label className="mb-1 block text-xs text-[#C8E1F5]">اختر المسابقة</label>
                    <select
                      required
                      value={raffleSourceId}
                      onChange={(e) => {
                        setRaffleSourceId(e.target.value);
                        const found = dashboard.contests.find((c) => String(c.id) === e.target.value);
                        if (found) {
                          setRaffleEventTitle(found.title);
                          setRafflePrizeTitle(found.prize_description);
                          setRaffleCoins(String(found.prize_coins));
                        }
                      }}
                      className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                    >
                      <option value="">-- اختر المسابقة --</option>
                      {dashboard.contests.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({c.participant_count} مشارك)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {raffleSourceMode === 'draw' && (
                  <div>
                    <label className="mb-1 block text-xs text-[#C8E1F5]">اختر القرعة / السحب</label>
                    <select
                      required
                      value={raffleSourceId}
                      onChange={(e) => {
                        setRaffleSourceId(e.target.value);
                        const found = dashboard.draws.find((d) => String(d.id) === e.target.value);
                        if (found) {
                          setRaffleEventTitle(found.title);
                          setRafflePrizeTitle(found.prize_title);
                          setRaffleCoins(String(found.prize_coins));
                        }
                      }}
                      className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                    >
                      <option value="">-- اختر القرعة --</option>
                      {dashboard.draws.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title} ({d.entry_count} مشارك)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">اسم المسابقة / القرعة المعلن</label>
                  <input
                    type="text"
                    required
                    value={raffleEventTitle}
                    onChange={(e) => setRaffleEventTitle(e.target.value)}
                    placeholder="مثال: سحب قيصر الذهبي الأسبوعي"
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">عدد الفائزين المطلوب سحبهم</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={raffleWinnerCount}
                    onChange={(e) => setRaffleWinnerCount(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                </div>
              </div>

              {raffleSourceMode === 'custom_names' && (
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">
                    قائمة الأسماء المشاركة (اكتب كل اسم في سطر مستقل أو افصل بفاصلة)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={raffleCustomNamesText}
                    onChange={(e) => setRaffleCustomNamesText(e.target.value)}
                    placeholder={'أحمد محمد العلي\nسارة خالد الأحمد\nمحمود حسن\nنور الهدى'}
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">تعبئة من دليل الجوائز (اختياري)</label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const p = dashboard.prizes.find((item) => String(item.id) === e.target.value);
                      if (p) {
                        setRafflePrizeTitle(p.title);
                        setRaffleCoins(String(p.coin_value));
                        const cat = resolvePrizeTypeLabel(p.category);
                        const isKnown = PRIZE_TYPE_OPTIONS.some((o) => o.value === cat);
                        if (isKnown) {
                          setRafflePrizeType(cat);
                        } else {
                          setRafflePrizeType('__custom__');
                          setRaffleCustomPrizeType(cat);
                        }
                      }
                    }}
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                  >
                    <option value="">-- اختر جائزة جاهزة أو اكتب أدناه --</option>
                    {dashboard.prizes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({resolvePrizeTypeLabel(p.category)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">الجائزة الممنوحة</label>
                  <input
                    type="text"
                    required
                    value={rafflePrizeTitle}
                    onChange={(e) => setRafflePrizeTitle(e.target.value)}
                    placeholder="مثال: 50 دولار نقداً / هاتف ذكي"
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">نوع الجائزة</label>
                  <select
                    value={rafflePrizeType}
                    onChange={(e) => setRafflePrizeType(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 text-sm text-[#F0F8FF]"
                  >
                    {PRIZE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    <option value="__custom__">نوع مخصص آخر...</option>
                  </select>
                  {rafflePrizeType === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={raffleCustomPrizeType}
                      onChange={(e) => setRaffleCustomPrizeType(e.target.value)}
                      placeholder="اكتب نوع الجائزة..."
                      className="mt-2 w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-1.5 text-xs text-[#F0F8FF]"
                    />
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">كوينز تضاف لكل فائز (اختياري)</label>
                  <input
                    type="number"
                    min={0}
                    value={raffleCoins}
                    onChange={(e) => setRaffleCoins(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#C8E1F5]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={raffleCreditCoins}
                      onChange={(e) => setRaffleCreditCoins(e.target.checked)}
                      className="accent-[#38BDF8]"
                    />
                    <span>إضافة الكوينز تلقائياً إلى محافظ الفائزين المسجلين</span>
                  </label>
                  {(raffleSourceMode === 'contest' || raffleSourceMode === 'draw') && (
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={raffleFallbackAllPlayers}
                        onChange={(e) => setRaffleFallbackAllPlayers(e.target.checked)}
                        className="accent-[#38BDF8]"
                      />
                      <span>في حال عدم وجود منضمين، اسحب من جميع اللاعبين النشطين</span>
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={raffleRunning}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] shadow-[0_0_24px_rgba(56,189,248,0.3)] hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Shuffle className={`h-4 w-4 ${raffleRunning ? 'animate-spin' : ''}`} />
                  <span>{raffleRunning ? 'جاري سحب القرعة...' : 'سحب القرعة لاختيار الفائزين الآن'}</span>
                </button>
              </div>
            </form>

            {raffleResult && (
              <div className="rounded-xl border border-emerald-400/45 bg-[#061C34]/95 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold">
                    <Trophy className="h-5 w-5" />
                    <span>نتيجة سحب القرعة الموثقة — {raffleResult.eventTitle}</span>
                  </div>
                  <span className="font-mono-num text-xs text-[#7DD3FC]" dir="ltr">
                    SEED: {raffleResult.seedHash} · POOL: {raffleResult.totalPoolCount}
                  </span>
                </div>
                <p className="text-xs text-[#BAE6FD]">
                  الجائزة: {raffleResult.prizeTitle}
                  {raffleResult.prizeType ? ` · النوع: ${raffleResult.prizeType}` : ''}
                  {raffleResult.coinsAwarded > 0
                    ? ` · المكافأة: ${raffleResult.coinsAwarded.toLocaleString('en-US')} مايار كوينز`
                    : ''}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {raffleResult.winners.map((w, idx) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#38BDF8]/35 bg-[#0C2F54]/85 px-3.5 py-2.5"
                    >
                      <span className="font-bold text-[#F0F8FF] text-sm">
                        {idx + 1}. {w.username}
                      </span>
                      <span className="text-xs text-emerald-300 font-semibold">فائز موثق</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 2. MANUAL WINNERS MANAGEMENT ("إضافة أسماء الفائزين") */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-[#38BDF8]" />
                <div>
                  <h2 className="text-lg font-bold text-[#F0F8FF]">
                    إضافة وتوثيق أسماء الفائزين يدوياً
                  </h2>
                  <p className="text-xs text-[#8DB2CF]">
                    أضف اسم الفائز (من اللاعبين المسجلين أو أي اسم مخصص) مع المسابقة ونوع الجائزة ليظهر فوراً في لوحة التحكم والصفحة الرئيسية
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-sky-300/20 bg-[#082240]/85 p-1">
                <button
                  type="button"
                  onClick={() => setWinnerMode('player')}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-bold whitespace-nowrap cursor-pointer ${
                    winnerMode === 'player'
                      ? 'bg-[#38BDF8] text-[#041220]'
                      : 'text-[#9CC0DF] hover:text-[#F0F8FF]'
                  }`}
                >
                  اختيار لاعب مسجل
                </button>
                <button
                  type="button"
                  onClick={() => setWinnerMode('custom')}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-bold whitespace-nowrap cursor-pointer ${
                    winnerMode === 'custom'
                      ? 'bg-[#38BDF8] text-[#041220]'
                      : 'text-[#9CC0DF] hover:text-[#F0F8FF]'
                  }`}
                >
                  كتابة اسم فائز يدوياً
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const finalType =
                  winnerPrizeType === '__custom__'
                    ? winnerCustomPrizeType.trim()
                    : winnerPrizeType;
                runAction(async () => {
                  await apiRequest('/api/admin/winners', {
                    method: 'POST',
                    body: JSON.stringify({
                      userId: winnerMode === 'player' ? winnerPlayerId : null,
                      winnerName: winnerMode === 'custom' ? winnerCustomName : '',
                      sourceTitle: winnerSourceTitle,
                      prizeTitle: winnerPrizeTitle,
                      prizeType: finalType,
                      coinsAwarded: Number(winnerCoins || 0),
                      creditToWallet: winnerMode === 'player' ? winnerCreditWallet : false,
                    }),
                  });
                  setWinnerCustomName('');
                  setWinnerPlayerId('');
                  setWinnerSourceTitle('');
                  setWinnerPrizeTitle('');
                  setWinnerCoins('0');
                }, 'تمت إضافة اسم الفائز وتوثيق الجائزة بنجاح.');
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {winnerMode === 'player' ? (
                  <select
                    required
                    value={winnerPlayerId}
                    onChange={(e) => setWinnerPlayerId(e.target.value)}
                    className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  >
                    <option value="">-- اختر اللاعب الفائز --</option>
                    {dashboard.players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.username} ({p.phone})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={winnerCustomName}
                    onChange={(e) => setWinnerCustomName(e.target.value)}
                    placeholder="اسم الفائز الكامل"
                    className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                )}

                <div>
                  <input
                    type="text"
                    required
                    list="admin-contests-datalist"
                    value={winnerSourceTitle}
                    onChange={(e) => setWinnerSourceTitle(e.target.value)}
                    placeholder="اسم المسابقة أو القرعة"
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                  <datalist id="admin-contests-datalist">
                    {dashboard.contests.map((c) => (
                      <option key={`c-${c.id}`} value={c.title} />
                    ))}
                    {dashboard.draws.map((d) => (
                      <option key={`d-${d.id}`} value={d.title} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <input
                    type="text"
                    required
                    list="admin-prizes-datalist"
                    value={winnerPrizeTitle}
                    onChange={(e) => {
                      setWinnerPrizeTitle(e.target.value);
                      const matched = dashboard.prizes.find((p) => p.title === e.target.value);
                      if (matched) {
                        setWinnerCoins(String(matched.coin_value));
                        const cat = resolvePrizeTypeLabel(matched.category);
                        if (PRIZE_TYPE_OPTIONS.some((o) => o.value === cat)) {
                          setWinnerPrizeType(cat);
                        } else {
                          setWinnerPrizeType('__custom__');
                          setWinnerCustomPrizeType(cat);
                        }
                      }
                    }}
                    placeholder="اسم الجائزة (مثال: 100 دولار / شاشة)"
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                  <datalist id="admin-prizes-datalist">
                    {dashboard.prizes.map((p) => (
                      <option key={`p-${p.id}`} value={p.title} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <select
                    value={winnerPrizeType}
                    onChange={(e) => setWinnerPrizeType(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  >
                    {PRIZE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    <option value="__custom__">نوع مخصص آخر...</option>
                  </select>
                  {winnerPrizeType === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={winnerCustomPrizeType}
                      onChange={(e) => setWinnerCustomPrizeType(e.target.value)}
                      placeholder="اكتب نوع الجائزة..."
                      className="mt-2 w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-1.5 text-xs text-[#F0F8FF]"
                    />
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    value={winnerCoins}
                    onChange={(e) => setWinnerCoins(e.target.value)}
                    placeholder="كوينز"
                    className="w-24 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                  <button
                    type="submit"
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#38BDF8] px-3 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>إضافة الفائز</span>
                  </button>
                </div>
              </div>

              {winnerMode === 'player' && (
                <label className="inline-flex items-center gap-2 text-xs text-[#C8E1F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={winnerCreditWallet}
                    onChange={(e) => setWinnerCreditWallet(e.target.checked)}
                    className="accent-[#38BDF8]"
                  />
                  <span>إضافة قيمة الكوينز المحددة إلى محفظة اللاعب تلقائياً</span>
                </label>
              )}
            </form>

            {dashboard.winners.length > 0 && (
              <div className="overflow-x-auto border-t border-sky-300/15 pt-4">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                    <tr>
                      <th className="px-3 py-2">الفائز</th>
                      <th className="px-3 py-2">المسابقة / الحدث</th>
                      <th className="px-3 py-2">الجائزة</th>
                      <th className="px-3 py-2">نوع الجائزة</th>
                      <th className="px-3 py-2">الكوينز</th>
                      <th className="px-3 py-2">التاريخ</th>
                      <th className="px-3 py-2">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {dashboard.winners.slice(0, 25).map((w) => (
                      <tr key={w.id}>
                        <td className="px-3 py-2 font-bold text-[#38BDF8]">{w.username}</td>
                        <td className="px-3 py-2 text-[#F0F8FF]">{w.source_title}</td>
                        <td className="px-3 py-2 text-[#C8E1F5]">{w.prize_title}</td>
                        <td className="px-3 py-2 text-xs text-[#BAE6FD]">
                          {resolvePrizeTypeLabel(w.prize_type)}
                        </td>
                        <td className="px-3 py-2 font-mono-num">{w.coins_awarded}</td>
                        <td className="px-3 py-2 font-mono-num text-xs text-[#7AA3C4]">
                          {w.created_at}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiRequest(`/api/admin/winners/${w.id}`, {
                                    method: 'DELETE',
                                  }),
                                'تم حذف سجل الفائز.'
                              )
                            }
                            aria-label="حذف الفائز"
                            className="text-red-300 hover:text-red-200 cursor-pointer p-1"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <AiContestStudio
            attachedQuestions={contestQuestions}
            onApplyToContest={({ title, description, questions }) => {
              if (title) setContestTitle(title);
              if (description) setContestDesc(description);
              setContestQuestions(questions);
            }}
            onFeedback={setFeedback}
          />

          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#F0F8FF]">إنشاء مسابقة جديدة</h2>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const p = dashboard.prizes.find((item) => String(item.id) === e.target.value);
                    if (p) {
                      setContestPrizeDesc(`${p.title} (${resolvePrizeTypeLabel(p.category)})`);
                      setContestPrizeCoins(String(p.coin_value));
                    }
                  }}
                  className="rounded-lg border border-sky-300/20 bg-[#082240]/90 px-3 py-1.5 text-xs text-[#BAE6FD]"
                >
                  <option value="">تعبئة الجائزة من الدليل...</option>
                  {dashboard.prizes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} · {resolvePrizeTypeLabel(p.category)}
                    </option>
                  ))}
                </select>
                {contestQuestions.length > 0 && (
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-mono-num font-bold text-[#38BDF8]">
                      مرفق {contestQuestions.length} أسئلة من الاستوديو الذكي
                    </span>
                    <button
                      type="button"
                      onClick={() => setContestQuestions([])}
                      className="text-red-300 hover:text-red-200 cursor-pointer"
                    >
                      إزالة الأسئلة المرفقة
                    </button>
                  </div>
                )}
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest('/api/admin/contests', {
                    method: 'POST',
                    body: JSON.stringify({
                      title: contestTitle,
                      description: contestDesc,
                      startDate: contestStart,
                      endDate: contestEnd,
                      prizeDescription: contestPrizeDesc,
                      prizeCoins: contestPrizeCoins,
                      entryRewardCoins: contestEntryCoins,
                      questions: contestQuestions,
                    }),
                  });
                  setContestTitle('');
                  setContestDesc('');
                  setContestPrizeDesc('');
                  setContestQuestions([]);
                }, 'تم إنشاء المسابقة الجديدة بنجاح.');
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <input
                type="text"
                required
                value={contestTitle}
                onChange={(e) => setContestTitle(e.target.value)}
                placeholder="عنوان المسابقة"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <input
                type="date"
                value={contestStart}
                onChange={(e) => setContestStart(e.target.value)}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <input
                type="date"
                value={contestEnd}
                onChange={(e) => setContestEnd(e.target.value)}
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <input
                type="text"
                required
                value={contestPrizeDesc}
                onChange={(e) => setContestPrizeDesc(e.target.value)}
                placeholder="وصف الجائزة ونوعها"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <input
                type="number"
                value={contestPrizeCoins}
                onChange={(e) => setContestPrizeCoins(e.target.value)}
                placeholder="كوينز الجائزة الكبرى"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <input
                type="number"
                value={contestEntryCoins}
                onChange={(e) => setContestEntryCoins(e.target.value)}
                placeholder="مكافأة المشاركة الفورية"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <textarea
                required
                rows={2}
                value={contestDesc}
                onChange={(e) => setContestDesc(e.target.value)}
                placeholder="وصف وشروط المسابقة..."
                className="sm:col-span-2 lg:col-span-3 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-[#38BDF8] px-5 py-2 text-xs font-bold text-[#041220] cursor-pointer"
              >
                {contestQuestions.length > 0
                  ? `نشر المسابقة مع ${contestQuestions.length} أسئلة`
                  : 'نشر المسابقة'}
              </button>
            </form>

            <div className="divide-y divide-sky-300/15 pt-2">
              {dashboard.contests.map((c) => (
                <div key={c.id} className="py-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-bold text-[#F0F8FF]">
                        {c.title} ({c.status === 'active' ? 'نشطة' : 'مغلقة'})
                      </p>
                      <p className="text-xs text-[#8DB2CF]">
                        المشاركون: {c.participant_count}
                        {c.questions && c.questions.length > 0 ? ` · الأسئلة: ${c.questions.length}` : ''}
                        {' · '}الجائزة: {c.prize_description}
                        {c.winner_username ? ` · الفائز: ${c.winner_username}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {c.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(async () => {
                                const res = await apiRequest<{
                                  seedHash: string;
                                  winners: Array<{ username: string }>;
                                }>('/api/admin/raffle/draw', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    sourceMode: 'contest',
                                    sourceId: c.id,
                                    eventTitle: c.title,
                                    prizeTitle: c.prize_description,
                                    coinsAwarded: c.prize_coins,
                                    winnerCount: 1,
                                    fallbackToAllPlayersIfEmpty: true,
                                    closeSourceAfterDraw: true,
                                  }),
                                });
                                return `تم سحب القرعة للمسابقة (${res.seedHash}) — الفائز: ${res.winners.map((w) => w.username).join('، ')}`;
                              }, 'تم سحب القرعة واختيار الفائز وتوثيقه.')
                            }
                            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3.5 py-1.5 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
                          >
                            <Shuffle className="h-3.5 w-3.5" />
                            <span>سحب القرعة الآن</span>
                          </button>

                          {c.participants.length > 0 && (
                            <>
                              <select
                                value={selectedContestWinner[c.id] || ''}
                                onChange={(e) =>
                                  setSelectedContestWinner({
                                    ...selectedContestWinner,
                                    [c.id]: e.target.value,
                                  })
                                }
                                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-1.5 text-xs text-[#F0F8FF]"
                              >
                                <option value="">اختيار عشوائي من المشاركين</option>
                                {c.participants.map((p) => (
                                  <option key={p.user_id} value={p.user_id}>
                                    {p.username}
                                    {p.total_gradable ? ` (${p.auto_score ?? 0}/${p.total_gradable})` : ''}
                                    {p.submission_note ? ` — ${p.submission_note.slice(0, 25)}` : ''}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiRequest(`/api/admin/contests/${c.id}/select-winner`, {
                                        method: 'POST',
                                        body: JSON.stringify({
                                          winnerUserId: selectedContestWinner[c.id] || null,
                                        }),
                                      }),
                                    'تم توثيق الفائز وإغلاق المسابقة.'
                                  )
                                }
                                className="min-h-[36px] rounded-lg border border-[#38BDF8]/40 bg-[#082240] px-3 py-1.5 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer whitespace-nowrap"
                              >
                                توثيق الفائز المحدد
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiRequest(`/api/admin/contests/${c.id}/close`, {
                                    method: 'POST',
                                  }),
                                'تم إغلاق المسابقة.'
                              )
                            }
                            className="min-h-[36px] rounded-lg border border-sky-300/20 px-3 py-1.5 text-xs text-[#C8E1F5] cursor-pointer whitespace-nowrap"
                          >
                            إغلاق فقط
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () =>
                              apiRequest(`/api/admin/contests/${c.id}`, {
                                method: 'DELETE',
                              }),
                            'تم حذف المسابقة.'
                          )
                        }
                        aria-label="حذف المسابقة"
                        className="p-1.5 text-red-300 hover:text-red-200 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Prizes & Prize Types Catalog */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-[#38BDF8]" />
              <div>
                <h2 className="text-lg font-bold text-[#F0F8FF]">
                  دليل أنواع الجوائز والهدايا (إضافة / تعديل / حذف)
                </h2>
                <p className="text-xs text-[#8DB2CF]">
                  أضف الجوائز وحدد نوع كل جائزة (نقدية، مايار كوينز، إلكترونيات، مركبات، أو نوع مخصص) لاستخدامها في المسابقات والقرعة والعجلة
                </p>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const finalCat =
                  prizeCategory === '__custom__'
                    ? prizeCustomCategory.trim() || 'عامة'
                    : prizeCategory;
                runAction(async () => {
                  const willWheel = prizeAddToWheel;
                  const willActivate = prizeAddToWheel && prizeActivateStop;
                  await apiRequest('/api/admin/prizes', {
                    method: 'POST',
                    body: JSON.stringify({
                      title: prizeTitle,
                      description: prizeDesc,
                      coinValue: prizeValue,
                      category: finalCat,
                      addToWheel: willWheel,
                      imageUrl: prizeImageUrl,
                      activateStopMode: willActivate,
                    }),
                  });
                  setPrizeTitle('');
                  setPrizeDesc('');
                  setPrizeCustomCategory('');
                  setPrizeActivateStop(false);
                }, prizeAddToWheel ? 'تمت إضافة الجائزة ونوعها وإضافة خيار التوقف لها في العجلة.' : 'تمت إضافة الجائزة ونوعها بنجاح.');
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  required
                  value={prizeTitle}
                  onChange={(e) => setPrizeTitle(e.target.value)}
                  placeholder="اسم الجائزة / الهدية"
                  className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <div>
                  <select
                    value={prizeCategory}
                    onChange={(e) => setPrizeCategory(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  >
                    {PRIZE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    <option value="__custom__">نوع جائزة مخصص...</option>
                  </select>
                  {prizeCategory === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={prizeCustomCategory}
                      onChange={(e) => setPrizeCustomCategory(e.target.value)}
                      placeholder="اكتب نوع الجائزة الجديد..."
                      className="mt-2 w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-1.5 text-xs text-[#F0F8FF]"
                    />
                  )}
                </div>
                <input
                  type="text"
                  value={prizeDesc}
                  onChange={(e) => setPrizeDesc(e.target.value)}
                  placeholder="الوصف أو تفاصيل الجائزة"
                  className="lg:col-span-2 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={prizeValue}
                    onChange={(e) => setPrizeValue(e.target.value)}
                    placeholder="القيمة"
                    className="w-24 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-[#38BDF8] px-3 py-2 text-xs font-bold text-[#041220] cursor-pointer whitespace-nowrap"
                  >
                    إضافة الجائزة
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-300/15 bg-[#082240]/55 px-3 py-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#BAE6FD] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prizeAddToWheel}
                    onChange={(e) => setPrizeAddToWheel(e.target.checked)}
                    className="accent-[#38BDF8]"
                  />
                  <span>إضافتها أيضاً إلى العجلة وإنشاء خيار توقف لها تلقائياً</span>
                </label>
                {prizeAddToWheel && (
                  <>
                    <select
                      value={prizeImageUrl.startsWith('data:image/') ? '__custom__' : prizeImageUrl}
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') {
                          setPrizeImageUrl(e.target.value);
                        }
                      }}
                      className="min-w-[180px] rounded-lg border border-sky-300/15 bg-[#082240]/90 px-2.5 py-1.5 text-xs text-[#F0F8FF]"
                    >
                      {prizeImageUrl.startsWith('data:image/') && (
                        <option value="__custom__">صورة مرفوعة</option>
                      )}
                      {WHEEL_IMAGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1 rounded-lg border border-sky-300/25 bg-[#0C2F54]/80 px-2.5 py-1.5 text-xs text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer">
                      <Upload className="h-3 w-3" />
                      <span>رفع صورة</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const dataUri = await compressPrizeImageFile(file);
                            setPrizeImageUrl(dataUri);
                          } catch (err) {
                            setFeedback({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'تعذر تحميل الصورة.',
                            });
                          }
                        }}
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-[#C8E1F5] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prizeActivateStop}
                        onChange={(e) => setPrizeActivateStop(e.target.checked)}
                        className="accent-[#38BDF8]"
                      />
                      <span>تفعيل التوقف عليها فوراً</span>
                    </label>
                  </>
                )}
              </div>
            </form>
            <div className="divide-y divide-sky-300/15 text-sm">
              {dashboard.prizes.map((pr) => {
                const matchedWheelSeg = dashboard.wheelSegments.find(
                  (s) => s.is_active === 1 && s.label.trim() === pr.title.trim()
                );
                const isLockedToPrize =
                  Boolean(matchedWheelSeg) &&
                  (dashboard.wheelControlMode || 'safe_pool') === String(matchedWheelSeg!.id);
                const prizeCatLabel = resolvePrizeTypeLabel(pr.category);

                return editingPrizeId === pr.id ? (
                  <div key={pr.id} className="py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-center">
                    <input
                      type="text"
                      value={editPrizeTitle}
                      onChange={(e) => setEditPrizeTitle(e.target.value)}
                      className="rounded-lg border border-sky-300/25 bg-[#082240]/90 px-3 py-1.5 text-xs text-[#F0F8FF]"
                    />
                    <div>
                      <select
                        value={editPrizeCategory}
                        onChange={(e) => setEditPrizeCategory(e.target.value)}
                        className="w-full rounded-lg border border-sky-300/25 bg-[#082240]/90 px-2.5 py-1.5 text-xs text-[#F0F8FF]"
                      >
                        {PRIZE_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                        <option value="__custom__">نوع مخصص...</option>
                      </select>
                      {editPrizeCategory === '__custom__' && (
                        <input
                          type="text"
                          value={editPrizeCustomCategory}
                          onChange={(e) => setEditPrizeCustomCategory(e.target.value)}
                          placeholder="اكتب نوع الجائزة..."
                          className="mt-1 w-full rounded-lg border border-sky-300/25 bg-[#082240]/90 px-2.5 py-1 text-xs text-[#F0F8FF]"
                        />
                      )}
                    </div>
                    <input
                      type="text"
                      value={editPrizeDesc}
                      onChange={(e) => setEditPrizeDesc(e.target.value)}
                      placeholder="الوصف"
                      className="lg:col-span-2 rounded-lg border border-sky-300/25 bg-[#082240]/90 px-3 py-1.5 text-xs text-[#F0F8FF]"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        value={editPrizeValue}
                        onChange={(e) => setEditPrizeValue(e.target.value)}
                        className="w-20 rounded-lg border border-sky-300/25 bg-[#082240]/90 px-2 py-1.5 font-mono-num text-xs text-[#F0F8FF]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const finalEditCat =
                            editPrizeCategory === '__custom__'
                              ? editPrizeCustomCategory.trim() || 'عامة'
                              : editPrizeCategory;
                          runAction(async () => {
                            await apiRequest(`/api/admin/prizes/${pr.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                title: editPrizeTitle,
                                description: editPrizeDesc,
                                coinValue: editPrizeValue,
                                category: finalEditCat,
                              }),
                            });
                            setEditingPrizeId(null);
                          }, 'تم تعديل الجائزة ونوعها.');
                        }}
                        className="rounded bg-[#38BDF8] px-2.5 py-1.5 text-xs font-bold text-[#041220] cursor-pointer"
                      >
                        حفظ
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPrizeId(null)}
                        className="rounded border border-sky-300/25 px-2 py-1.5 text-xs text-[#C8E1F5] cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                ) : (
                  <div key={pr.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-[#F0F8FF]">{pr.title}</p>
                      <p className="text-xs text-[#8DB2CF]">
                        النوع: {prizeCatLabel}
                        {pr.description ? ` · ${pr.description}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs text-[#38BDF8]">
                        {pr.coin_value} كوينز
                      </span>
                      {matchedWheelSeg ? (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                apiRequest('/api/admin/wheel/control', {
                                  method: 'PUT',
                                  body: JSON.stringify({ mode: String(matchedWheelSeg.id) }),
                                }),
                              `تم تثبيت العجلة لتتوقف عند «${pr.title}» فقط.`
                            )
                          }
                          className={`rounded border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                            isLockedToPrize
                              ? 'border-emerald-400 bg-emerald-400 text-[#041220]'
                              : 'border-[#38BDF8]/40 bg-[#082240]/80 text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220]'
                          }`}
                        >
                          {isLockedToPrize ? '✓ تتوقف العجلة هنا' : 'إيقاف العجلة هنا'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                apiRequest('/api/admin/wheel/segments', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    label: pr.title,
                                    coinReward: 0,
                                    spinsReward: 0,
                                    weight: 3,
                                    imageUrl: '/src/assets/images/ufo_prize_capsule_1795323639990.jpg',
                                  }),
                                }),
                              `تمت إضافة «${pr.title}» للعجلة وإنشاء خيار توقف لها.`
                            )
                          }
                          className="rounded border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-400 hover:text-[#041220] cursor-pointer"
                        >
                          إضافة للعجلة + خيار توقف
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPrizeId(pr.id);
                          setEditPrizeTitle(pr.title);
                          setEditPrizeDesc(pr.description);
                          setEditPrizeValue(String(pr.coin_value));
                          const known = PRIZE_TYPE_OPTIONS.some((o) => o.value === prizeCatLabel);
                          if (known) {
                            setEditPrizeCategory(prizeCatLabel);
                            setEditPrizeCustomCategory('');
                          } else {
                            setEditPrizeCategory('__custom__');
                            setEditPrizeCustomCategory(prizeCatLabel);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded border border-sky-300/25 px-2 py-1 text-xs text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () => apiRequest(`/api/admin/prizes/${pr.id}`, { method: 'DELETE' }),
                            'تم حذف الجائزة.'
                          )
                        }
                        aria-label="حذف الجائزة"
                        className="text-red-300 hover:text-red-200 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: SETTINGS, SURVEYS & TASKS */}
      {activeTab === 'settings' && (
        <div className="space-y-8">
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-[#38BDF8]" />
              <h2 className="text-lg font-bold text-[#F0F8FF]">
                إعدادات التطبيق وقيم المكافآت
              </h2>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  () =>
                    apiRequest('/api/admin/settings', {
                      method: 'PUT',
                      body: JSON.stringify({ settings: settingsForm }),
                    }),
                  'تم حفظ إعدادات المنصة وقيم المكافآت.'
                );
              }}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {dashboard.settings
                .filter(
                  (s) =>
                    s.key !== 'wheel_forced_segment_id' &&
                    s.key !== 'wheel_ultra_11_seeded_v1' &&
                    s.key !== 'wheel_safe_pool_enforced_v1' &&
                    s.key !== 'wheel_xiaomi_phone_seeded_v1' &&
                    s.key !== 'wheel_custom_modes_v1' &&
                    s.key !== 'wheel_5_new_gifts_seeded_v1'
                )
                .map((s) => (
                <div key={s.key}>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">{s.label}</label>
                  <input
                    type="text"
                    value={settingsForm[s.key] ?? ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, [s.key]: e.target.value })
                    }
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                  />
                </div>
              ))}
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-[#38BDF8] px-6 py-2 text-sm font-bold text-[#041220] cursor-pointer"
                >
                  حفظ كافة الإعدادات
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-[#38BDF8]" />
                <h2 className="text-lg font-bold text-[#F0F8FF]">
                  حالة بوابة رسائل SMS واختبار الإرسال
                </h2>
              </div>
              <span
                className={`rounded-md px-2.5 py-1 text-xs font-bold border ${
                  smsStatus?.configured
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                }`}
              >
                {smsStatus?.configured
                  ? `متصل (${smsStatus.activeProvider})`
                  : 'غير مربوط بعد (التحقق الفوري على الشاشة)'}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#A7C8E2]">
              يتم ربط مزود رسائل SMS بأمان عبر متغيرات البيئة في الخادم (Settings → Secrets) دون تخزين مفاتيح سرية داخل المتصفح. عند تفعيل أي مزود أدناه، سيتم إرسال رمز التحقق تلقائياً عبر SMS وإخفاؤه من الشاشة.
            </p>

            {smsStatus && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {smsStatus.supportedProviders.map((prov) => {
                  const isActive = smsStatus.activeProvider === prov.id;
                  return (
                    <div
                      key={prov.id}
                      className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                        isActive
                          ? 'border-emerald-400/40 bg-emerald-500/10'
                          : 'border-sky-300/15 bg-[#082240]/70'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#F0F8FF]">{prov.label}</span>
                        {isActive && (
                          <span className="text-[11px] font-bold text-emerald-300">مُفعّل</span>
                        )}
                      </div>
                      <p className="font-mono-num text-[11px] text-[#7DD3FC]" dir="ltr">
                        {prov.envVars.join(' • ')}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  const res = await apiRequest<{ ok: boolean; message: string }>('/api/admin/sms-test', {
                    method: 'POST',
                    body: JSON.stringify({ phone: smsTestPhone }),
                  });
                  return res.message;
                }, 'تم إرسال رسالة الاختبار بنجاح.');
              }}
              className="flex flex-wrap items-end gap-3 pt-1"
            >
              <div className="flex-1 min-w-[220px]">
                <label className="mb-1 block text-xs text-[#C8E1F5]">
                  اختبار إرسال SMS إلى رقم هاتف
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={smsTestPhone}
                  onChange={(e) => setSmsTestPhone(e.target.value)}
                  placeholder="+9639XXXXXXXX"
                  disabled={!smsStatus?.configured}
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-left font-mono-num text-sm text-[#F0F8FF] disabled:opacity-50"
                />
              </div>
              <button
                type="submit"
                disabled={!smsStatus?.configured || !smsTestPhone.trim()}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-4 py-2 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>إرسال رسالة تجريبية</span>
              </button>
            </form>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Surveys */}
            <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
              <h3 className="text-lg font-bold text-[#F0F8FF]">إنشاء استبيان جديد</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(async () => {
                    await apiRequest('/api/admin/surveys', {
                      method: 'POST',
                      body: JSON.stringify({
                        title: surveyTitle,
                        questionText: surveyQuestion,
                        options: surveyOptions,
                        rewardCoins: surveyCoins,
                      }),
                    });
                    setSurveyTitle('');
                    setSurveyQuestion('');
                  }, 'تم نشر الاستبيان.');
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  value={surveyTitle}
                  onChange={(e) => setSurveyTitle(e.target.value)}
                  placeholder="عنوان الاستبيان"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <input
                  type="text"
                  required
                  value={surveyQuestion}
                  onChange={(e) => setSurveyQuestion(e.target.value)}
                  placeholder="نص السؤال"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <textarea
                  rows={3}
                  value={surveyOptions}
                  onChange={(e) => setSurveyOptions(e.target.value)}
                  placeholder="خيار في كل سطر"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={surveyCoins}
                    onChange={(e) => setSurveyCoins(e.target.value)}
                    className="w-28 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                  >
                    إضافة الاستبيان
                  </button>
                </div>
              </form>
              <div className="divide-y divide-sky-300/15 text-sm pt-2">
                {dashboard.surveys.map((sv) => (
                  <div key={sv.id} className="py-2 flex items-center justify-between">
                    <span>{sv.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => apiRequest(`/api/admin/surveys/${sv.id}`, { method: 'PATCH' }),
                          'تم تغيير حالة الاستبيان.'
                        )
                      }
                      className="text-xs text-[#38BDF8] cursor-pointer"
                    >
                      {sv.is_active === 1 ? 'مفعل (إيقاف)' : 'معطل (تفعيل)'}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Tasks */}
            <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
              <h3 className="text-lg font-bold text-[#F0F8FF]">إنشاء مهمة جديدة</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(async () => {
                    await apiRequest('/api/admin/tasks', {
                      method: 'POST',
                      body: JSON.stringify({
                        title: taskTitle,
                        description: taskDesc,
                        rewardCoins: taskCoins,
                        rewardSpins: taskSpins,
                      }),
                    });
                    setTaskTitle('');
                    setTaskDesc('');
                  }, 'تمت إضافة المهمة.');
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="عنوان المهمة"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <input
                  type="text"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="وصف المهمة"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={taskCoins}
                    onChange={(e) => setTaskCoins(e.target.value)}
                    placeholder="كوينز"
                    className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                  <input
                    type="number"
                    value={taskSpins}
                    onChange={(e) => setTaskSpins(e.target.value)}
                    placeholder="فرص"
                    className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#38BDF8] px-3 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                  >
                    إضافة
                  </button>
                </div>
              </form>
              <div className="divide-y divide-sky-300/15 text-sm pt-2">
                {dashboard.tasks.map((tk) => (
                  <div key={tk.id} className="py-2 flex items-center justify-between">
                    <span>{tk.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => apiRequest(`/api/admin/tasks/${tk.id}`, { method: 'PATCH' }),
                          'تم تغيير حالة المهمة.'
                        )
                      }
                      className="text-xs text-[#38BDF8] cursor-pointer"
                    >
                      {tk.is_active === 1 ? 'مفعلة (إيقاف)' : 'معطلة (تفعيل)'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Promo Codes Management */}
          <section className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-[#F0F8FF]">أكواد الهدايا الترويجية (Promo Codes)</h3>
              <p className="mt-1 text-xs text-[#8DB2CF]">
                أنشئ أكواد هدايا محدودة الاستخدام ليستردها اللاعبون داخل المحفظة مقابل كوينز وفرص عجلة
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiRequest('/api/admin/promo-codes', {
                    method: 'POST',
                    body: JSON.stringify({
                      code: promoCode,
                      title: promoTitle,
                      rewardCoins: promoCoins,
                      rewardSpins: promoSpins,
                      maxUses: promoMaxUses,
                      expiresAt: promoExpires,
                    }),
                  });
                  setPromoCode('');
                  setPromoTitle('');
                  setPromoExpires('');
                }, 'تم إنشاء كود الهدية الترويجي بنجاح.');
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3"
            >
              <input
                type="text"
                required
                dir="ltr"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="RAMADAN50"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#BAE6FD] uppercase"
              />
              <input
                type="text"
                value={promoTitle}
                onChange={(e) => setPromoTitle(e.target.value)}
                placeholder="وصف الكود"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
              <input
                type="number"
                min="0"
                value={promoCoins}
                onChange={(e) => setPromoCoins(e.target.value)}
                placeholder="كوينز"
                title="مكافأة الكوينز"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <input
                type="number"
                min="0"
                value={promoSpins}
                onChange={(e) => setPromoSpins(e.target.value)}
                placeholder="فرص عجلة"
                title="مكافأة فرص العجلة"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <input
                type="number"
                min="1"
                value={promoMaxUses}
                onChange={(e) => setPromoMaxUses(e.target.value)}
                placeholder="أقصى استخدام"
                title="الحد الأقصى للاستخدام"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <input
                type="date"
                dir="ltr"
                value={promoExpires}
                onChange={(e) => setPromoExpires(e.target.value)}
                title="تاريخ انتهاء الصلاحية (اختياري)"
                className="rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-xs text-[#F0F8FF]"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
              >
                إضافة الكود
              </button>
            </form>

            <div className="divide-y divide-sky-300/15 text-sm">
              {(dashboard.promoCodes ?? []).map((pc) => (
                <div key={pc.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono-num font-bold text-[#BAE6FD]">
                      {pc.code} <span className="font-sans font-normal text-xs text-[#C8E1F5]">· {pc.title}</span>
                    </p>
                    <p className="text-xs text-[#8DB2CF] font-mono-num">
                      +{pc.reward_coins} كوينز · +{pc.reward_spins} فرص · الاستخدام: {pc.used_count}/{pc.max_uses}
                      {pc.expires_at ? ` · ينتهي: ${pc.expires_at}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () => apiRequest(`/api/admin/promo-codes/${pc.id}`, { method: 'PATCH' }),
                        'تم تحديث حالة كود الهدية.'
                      )
                    }
                    className="text-xs text-[#38BDF8] hover:text-[#BAE6FD] cursor-pointer"
                  >
                    {pc.is_active === 1 ? 'مفعل (إيقاف)' : 'معطل (تفعيل)'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 6: EXPORTS & AUDIT LOGS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-[#38BDF8]/30 bg-[#0C2F54]/72 backdrop-blur-md p-6 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-[#F0F8FF]">تقرير Excel الشامل (.xlsx)</h3>
                <p className="mt-1 text-xs text-[#8DB2CF]">
                  يتضمن ملخص المنصة، جدول اللاعبين، الفائزين، المعاملات، وسجل التدقيق.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  apiDownload('/api/admin/export/excel', `caesar-report-${new Date().toISOString().slice(0, 10)}.xlsx`).catch(
                    (err) => setFeedback({ type: 'err', text: err.message })
                  )
                }
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>تحميل Excel</span>
              </button>
            </div>

            <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-[#F0F8FF]">تقرير Word التنفيذي (.docx)</h3>
                <p className="mt-1 text-xs text-[#8DB2CF]">
                  مستند عربي منسق جاهز للطباعة والأرشفة الرسمية للإدارة.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  apiDownload('/api/admin/export/word', `caesar-report-${new Date().toISOString().slice(0, 10)}.docx`).catch(
                    (err) => setFeedback({ type: 'err', text: err.message })
                  )
                }
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-[#38BDF8]/40 px-4 py-2 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>تحميل Word</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#F0F8FF]">سجل التدقيق الكامل</h2>
              <input
                type="search"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder="تصفية السجل..."
                className="w-full sm:w-64 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                  <tr>
                    <th className="px-3 py-2">المنفذ</th>
                    <th className="px-3 py-2">الإجراء</th>
                    <th className="px-3 py-2">التفاصيل</th>
                    <th className="px-3 py-2">التوقيت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-300/10">
                  {filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2.5 font-medium text-[#F0F8FF]">
                        {log.actor_username}
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-xs text-[#38BDF8]">
                        {log.action}
                      </td>
                      <td className="px-3 py-2.5 text-[#C8E1F5]">{log.details}</td>
                      <td className="px-3 py-2.5 font-mono-num text-xs text-[#7AA3C4]">
                        {log.created_at}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
