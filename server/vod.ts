import { db } from './db.ts';
import { isBasicSafeHttpUrl } from './tv.ts';

export const VOD_GENRES: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'كل التصنيفات' },
  { key: 'drama', label: 'دراما' },
  { key: 'action', label: 'أكشن وإثارة' },
  { key: 'scifi', label: 'خيال علمي' },
  { key: 'history', label: 'تاريخي وملحمي' },
  { key: 'thriller', label: 'غموض وجريمة' },
  { key: 'comedy', label: 'كوميديا' },
  { key: 'family', label: 'عائلي وأنيميشن' },
  { key: 'documentary', label: 'وثائقي' },
];

export const VOD_ORIGINS: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'كل الأعمال' },
  { key: 'arabic', label: 'عربية' },
  { key: 'foreign', label: 'أجنبية مترجمة' },
  { key: 'dubbed', label: 'مدبلجة للعربية' },
];

const POSTER_ARABIC_DRAMA = '/src/assets/images/vod_poster_arabic_drama_1795538028786.jpg';
const POSTER_SCIFI_ACTION = '/src/assets/images/vod_poster_scifi_action_1795538029174.jpg';
const POSTER_DUBBED_EPIC = '/src/assets/images/vod_poster_dubbed_epic_1795538029478.jpg';
const POSTER_CRIME_THRILLER = '/src/assets/images/vod_poster_crime_thriller_1795538030019.jpg';
const POSTER_FAMILY_ANIM = '/src/assets/images/vod_poster_family_animation_1795538030484.jpg';
const HERO_CINEMA_BACKDROP = '/src/assets/images/caesar_tv_hero_cinema_1795538028222.jpg';
const POSTER_COSMOS_NEBULA = '/src/assets/images/cosmos_nebula_pillars_1795311143593.jpg';
const POSTER_COSMOS_SATURN = '/src/assets/images/cosmos_saturn_rings_1795311142495.jpg';
const POSTER_COSMOS_JUPITER = '/src/assets/images/cosmos_jupiter_storms_1795311143000.jpg';
const POSTER_COSMOS_EXO = '/src/assets/images/cosmos_exoplanet_horizon_1795311143275.jpg';
const POSTER_UFO_SKY = '/src/assets/images/ufo_sky_hero_1795323639433.jpg';
const POSTER_UFO_HORIZON = '/src/assets/images/ufo_cosmos_horizon_1795323638525.jpg';

// Verified open-cinema & adaptive HLS public streams for reliable smooth playback
const STREAM_HLS_TEARS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const STREAM_HLS_APPLE_BIP = 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8';
const STREAM_MP4_SINTEL = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4';
const STREAM_MP4_TEARS = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4';
const STREAM_MP4_BUNNY = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
const STREAM_MP4_ELEPHANTS = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4';
const STREAM_MP4_BLAZES = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';
const STREAM_MP4_ESCAPES = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4';
const STREAM_MP4_FUN = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4';
const STREAM_MP4_JOY = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4';
const STREAM_MP4_MELTDOWNS = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4';
const STREAM_MP4_BULLRUN = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4';

interface VodSeedSpec {
  slug: string;
  titleAr: string;
  titleOrig: string;
  kind: 'movie' | 'series';
  origin: 'arabic' | 'foreign' | 'dubbed';
  genre: string;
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
  isFeatured: number;
  viewsCount: number;
  seasons?: Array<{
    seasonNumber: number;
    episodes: Array<{
      episodeNumber: number;
      titleAr: string;
      durationMins: number;
      synopsis: string;
      streamUrl: string;
    }>;
  }>;
}

const ORIGIN_LABELS: Record<'arabic' | 'foreign' | 'dubbed', string> = {
  arabic: 'عربي',
  foreign: 'أجنبي مترجم',
  dubbed: 'مدبلج للعربية',
};

function getGenreLabel(genre: string): string {
  return VOD_GENRES.find((g) => g.key === genre)?.label || 'دراما';
}

const VOD_SEED_ITEMS: VodSeedSpec[] = [
  // ================= ARABIC MOVIES =================
  {
    slug: 'land-of-jasmine',
    titleAr: 'أرض الياسمين',
    titleOrig: 'Ard Al-Yasmin',
    kind: 'movie',
    origin: 'arabic',
    genre: 'drama',
    year: 2025,
    durationMins: 128,
    rating: 9.1,
    quality: '4K UHD',
    country: 'SY',
    languageLabel: 'العربية',
    dubbingOrSub: 'إنتاج عربي أصلي',
    director: 'حاتم المنصور',
    castText: 'باسل خياط، سلافة معمار، تيم حسن، أمل عرفة',
    synopsis: 'ملحمة اجتماعية دمشقية تدور حول عائلة عريقة تسعى للحفاظ على إرثها المعماري وحارتها القديمة وسط تحولات المدينة المتسارعة.',
    posterUrl: POSTER_ARABIC_DRAMA,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_SINTEL,
    isFeatured: 1,
    viewsCount: 48200,
  },
  {
    slug: 'nile-storm',
    titleAr: 'عاصفة النيل',
    titleOrig: 'Asifat Al-Nil',
    kind: 'movie',
    origin: 'arabic',
    genre: 'action',
    year: 2025,
    durationMins: 118,
    rating: 8.7,
    quality: '1080p FHD',
    country: 'EG',
    languageLabel: 'العربية',
    dubbingOrSub: 'إنتاج عربي أصلي',
    director: 'مروان حامد',
    castText: 'كريم عبد العزيز، أحمد عز، منى زكي، ماجد الكدواني',
    synopsis: 'ضابط تحقيقات سابق يجد نفسه في قلب مطاردة عالية المخاطر عبر القاهرة والإسكندرية لإحباط عملية تهريب آثار نادرة.',
    posterUrl: POSTER_CRIME_THRILLER,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_TEARS,
    isFeatured: 1,
    viewsCount: 41900,
  },
  {
    slug: 'memory-of-aleppo',
    titleAr: 'ذاكرة حلب',
    titleOrig: 'Zakirat Halab',
    kind: 'movie',
    origin: 'arabic',
    genre: 'history',
    year: 2024,
    durationMins: 134,
    rating: 8.9,
    quality: '1080p FHD',
    country: 'SY',
    languageLabel: 'العربية',
    dubbingOrSub: 'إنتاج عربي أصلي',
    director: 'الليث حجو',
    castText: 'أيمن زيدان، رشيد عساف، كاريس بشار، قيس الشيخ نجيب',
    synopsis: 'رحلة إنسانية درامية توثق حكايات الموسيقيين والحرفيين في أسواق حلب التاريخية عبر ثلاثة أجيال متعاقبة.',
    posterUrl: POSTER_DUBBED_EPIC,
    backdropUrl: POSTER_ARABIC_DRAMA,
    streamUrl: STREAM_HLS_TEARS,
    isFeatured: 0,
    viewsCount: 31400,
  },
  {
    slug: 'dubai-mission',
    titleAr: 'مهمة في دبي',
    titleOrig: 'Muhimma Fi Dubai',
    kind: 'movie',
    origin: 'arabic',
    genre: 'action',
    year: 2025,
    durationMins: 112,
    rating: 8.4,
    quality: '4K UHD',
    country: 'AE',
    languageLabel: 'العربية',
    dubbingOrSub: 'إنتاج عربي أصلي',
    director: 'سعيد الماروق',
    castText: 'قصي خولي، ظافر العابدين، نيللي كريم',
    synopsis: 'فريق أمن سيبراني عربي يخوض سباقاً مع الزمن بين ناطحات السحاب والصحراء لإيقاف اختراق مالي عالمي.',
    posterUrl: POSTER_SCIFI_ACTION,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_BLAZES,
    isFeatured: 0,
    viewsCount: 27650,
  },
  {
    slug: 'beirut-shadows',
    titleAr: 'ظلال بيروت',
    titleOrig: 'Zilal Beirut',
    kind: 'movie',
    origin: 'arabic',
    genre: 'thriller',
    year: 2024,
    durationMins: 109,
    rating: 8.5,
    quality: '1080p FHD',
    country: 'LB',
    languageLabel: 'العربية',
    dubbingOrSub: 'إنتاج عربي أصلي',
    director: 'فيليب أسمر',
    castText: 'نادين نسيب نجيم، عابد فهد، معتصم النهار',
    synopsis: 'صحفية استقصائية تكتشف خيوط قضية غامضة تعيد فتح ملفات قديمة في أحياء بيروت الساحلية.',
    posterUrl: POSTER_CRIME_THRILLER,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_ESCAPES,
    isFeatured: 0,
    viewsCount: 24300,
  },
  {
    slug: 'desert-moon-comedy',
    titleAr: 'قمر الصحراء',
    titleOrig: 'Qamar Al-Sahra',
    kind: 'movie',
    origin: 'arabic',
    genre: 'comedy',
    year: 2024,
    durationMins: 102,
    rating: 8.2,
    quality: '1080p FHD',
    country: 'SA',
    languageLabel: 'العربية',
    dubbingOrSub: 'إنتاج عربي أصلي',
    director: 'عبد الإله القرشي',
    castText: 'ناصر القصبي، حبيب الحبيب، يعقوب الفرحان',
    synopsis: 'كوميديا عائلية دافئة حول رحلة تخييم صحراوية تنقلب إلى سلسلة من المفارقات الطريفة بين الأصدقاء.',
    posterUrl: POSTER_FAMILY_ANIM,
    backdropUrl: POSTER_UFO_SKY,
    streamUrl: STREAM_MP4_FUN,
    isFeatured: 0,
    viewsCount: 22100,
  },
  {
    slug: 'alexandria-return',
    titleAr: 'العودة إلى الإسكندرية',
    titleOrig: 'Al-Awda Ila Al-Iskandariya',
    kind: 'movie',
    origin: 'arabic',
    genre: 'drama',
    year: 2023,
    durationMins: 121,
    rating: 8.6,
    quality: '1080p FHD',
    country: 'EG',
    languageLabel: 'العربية',
    dubbingOrSub: 'إنتاج عربي أصلي',
    director: 'خالد يوسف',
    castText: 'خالد النبوي، هند صبري، أمينة خليل',
    synopsis: 'بعد عشرين عاماً من الغربة، يعود مهندس معماري إلى ميناء الإسكندرية ليجد رسائل غامضة تغير نظرته للماضي.',
    posterUrl: POSTER_ARABIC_DRAMA,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_JOY,
    isFeatured: 0,
    viewsCount: 19800,
  },
  {
    slug: 'arab-astronomers-doc',
    titleAr: 'فلكيو الحضارة العربية',
    titleOrig: 'Falakiyo Al-Hadara',
    kind: 'movie',
    origin: 'arabic',
    genre: 'documentary',
    year: 2025,
    durationMins: 88,
    rating: 9.0,
    quality: '4K UHD',
    country: 'AE',
    languageLabel: 'العربية',
    dubbingOrSub: 'وثائقي عربي أصلي',
    director: 'طارق العوضي',
    castText: 'راوي العمل: جمال سليمان',
    synopsis: 'وثائقي بصري فائق الدقة يروي قصة المراصد الفلكية الإسلامية الأولى وخرائط النجوم التي ألهمت علم الفلك الحديث.',
    posterUrl: POSTER_COSMOS_SATURN,
    backdropUrl: POSTER_COSMOS_NEBULA,
    streamUrl: STREAM_MP4_BULLRUN,
    isFeatured: 0,
    viewsCount: 30200,
  },

  // ================= ARABIC SERIES =================
  {
    slug: 'old-alley-damascus',
    titleAr: 'حكايات الحارة الدمشقية',
    titleOrig: 'Hikayat Al-Hara',
    kind: 'series',
    origin: 'arabic',
    genre: 'drama',
    year: 2025,
    durationMins: 46,
    rating: 9.2,
    quality: '4K UHD',
    country: 'SY',
    languageLabel: 'العربية',
    dubbingOrSub: 'مسلسل عربي أصلي',
    director: 'بسام الملا',
    castText: 'عباس النوري، بسام كوسا، صباح الجزائري، وائل شرف',
    synopsis: 'مسلسل شامي عريق يستعرض قيم الشهامة والتكافل والتحديات الاجتماعية داخل أزقة دمشق التاريخية على مدار موسمين.',
    posterUrl: POSTER_ARABIC_DRAMA,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_SINTEL,
    isFeatured: 1,
    viewsCount: 64500,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'بوابة الحارة الجديدة', durationMins: 48, synopsis: 'تبدأ الأحداث بوصول ضيف غريب يطرق باب الزعيم حاملاً أمانة قديمة.', streamUrl: STREAM_MP4_SINTEL },
          { episodeNumber: 2, titleAr: 'مقهى الساحة', durationMins: 45, synopsis: 'تتصاعد النقاشات بين تجار السوق حول القرار الجديد.', streamUrl: STREAM_MP4_BLAZES },
          { episodeNumber: 3, titleAr: 'سر الخان القديم', durationMins: 47, synopsis: 'تكشف وثائق قديمة في الخان عن شراكة تاريخية منسية.', streamUrl: STREAM_MP4_ESCAPES },
          { episodeNumber: 4, titleAr: 'ليلة الفانوس', durationMins: 46, synopsis: 'اجتماع وجهاء الحارة لحسم الخلاف وإعادة الحق لأصحابه.', streamUrl: STREAM_MP4_TEARS },
          { episodeNumber: 5, titleAr: 'عهد الياسمين', durationMins: 50, synopsis: 'مواجهة كبرى تكشف معادن الرجال في لحظة الاختبار.', streamUrl: STREAM_HLS_TEARS },
        ],
      },
      {
        seasonNumber: 2,
        episodes: [
          { episodeNumber: 1, titleAr: 'عودة المسافر', durationMins: 48, synopsis: 'فصل جديد ينطلق بعودة أحد أبناء الحارة بعد سنوات من السفر.', streamUrl: STREAM_MP4_FUN },
          { episodeNumber: 2, titleAr: 'ميزان العدل', durationMins: 46, synopsis: 'تحديات اقتصادية جديدة تختبر تماسك أهالي الحي.', streamUrl: STREAM_MP4_JOY },
          { episodeNumber: 3, titleAr: 'فجر دمشق', durationMins: 52, synopsis: 'نهاية مشوقة تفتح آفاقاً جديدة للعائلات.', streamUrl: STREAM_MP4_SINTEL },
        ],
      },
    ],
  },
  {
    slug: 'cairo-secret-file',
    titleAr: 'الملف السري: القاهرة',
    titleOrig: 'Al-Malaf Al-Sirri',
    kind: 'series',
    origin: 'arabic',
    genre: 'thriller',
    year: 2025,
    durationMins: 44,
    rating: 8.8,
    quality: '1080p FHD',
    country: 'EG',
    languageLabel: 'العربية',
    dubbingOrSub: 'مسلسل عربي أصلي',
    director: 'تامر محسن',
    castText: 'هاني سلامة، ماجد المصري، عائشة بن أحمد',
    synopsis: 'قاضٍ نزيه يتولى التحقيق في ملف غامض يربط شبكات مصالح معقدة، ليجد نفسه أمام سلسلة اختبارات أخلاقية وأمنية.',
    posterUrl: POSTER_CRIME_THRILLER,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_TEARS,
    isFeatured: 0,
    viewsCount: 42800,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'المظروف المغلق', durationMins: 45, synopsis: 'يصل ملف سري إلى مكتب المستشار ليلاً دون توقيع.', streamUrl: STREAM_MP4_TEARS },
          { episodeNumber: 2, titleAr: 'الشاهد الصامت', durationMins: 43, synopsis: 'محاولة الوصول إلى الشاهد الوحيد قبل اختفائه.', streamUrl: STREAM_MP4_ESCAPES },
          { episodeNumber: 3, titleAr: 'تقاطع النيل', durationMins: 46, synopsis: 'مطاردة ليلية تكشف تورط شخصية غير متوقعة.', streamUrl: STREAM_MP4_MELTDOWNS },
          { episodeNumber: 4, titleAr: 'الحكم الأخير', durationMins: 49, synopsis: 'جلسة المحاكمة الفاصلة وإعلان الحقيقة أمام الرأي العام.', streamUrl: STREAM_HLS_TEARS },
        ],
      },
    ],
  },
  {
    slug: 'damascus-nights',
    titleAr: 'ليالي الشام الكبرى',
    titleOrig: 'Layali Al-Sham',
    kind: 'series',
    origin: 'arabic',
    genre: 'history',
    year: 2024,
    durationMins: 50,
    rating: 8.9,
    quality: '1080p FHD',
    country: 'SY',
    languageLabel: 'العربية',
    dubbingOrSub: 'مسلسل عربي أصلي',
    director: 'مثنى صبح',
    castText: 'سلوم حداد، منى واصف، عمار شلق، شكران مرتجى',
    synopsis: 'دراما تاريخية تتتبع مسيرة الأدباء والشعراء والتجار بين دمشق وبيروت في مطلع القرن العشرين.',
    posterUrl: POSTER_DUBBED_EPIC,
    backdropUrl: POSTER_ARABIC_DRAMA,
    streamUrl: STREAM_HLS_TEARS,
    isFeatured: 0,
    viewsCount: 35600,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'قافلة الفجر', durationMins: 50, synopsis: 'وصول القافلة التجارية الأولى إلى بوابة دمشق.', streamUrl: STREAM_HLS_TEARS },
          { episodeNumber: 2, titleAr: 'مطبعة الحرية', durationMins: 48, synopsis: 'تأسيس أول صحيفة أدبية في المدينة.', streamUrl: STREAM_MP4_SINTEL },
          { episodeNumber: 3, titleAr: 'قصيدة المطر', durationMins: 51, synopsis: 'تحديات ثقافية ومجتمعية تبلغ ذروتها.', streamUrl: STREAM_MP4_ELEPHANTS },
        ],
      },
    ],
  },
  {
    slug: 'gulf-pulse',
    titleAr: 'نبض الخليج',
    titleOrig: 'Nabd Al-Khaleej',
    kind: 'series',
    origin: 'arabic',
    genre: 'drama',
    year: 2025,
    durationMins: 42,
    rating: 8.5,
    quality: '4K UHD',
    country: 'KW',
    languageLabel: 'العربية',
    dubbingOrSub: 'مسلسل خليجي أصلي',
    director: 'محمد القفاص',
    castText: 'سعاد عبد الله، حياة الفهد، محمود بوشهري',
    synopsis: 'دراما خليجية إنسانية تناقش روابط الأسرة وطموحات الشباب في عالم الأعمال والتقنية الحديثة.',
    posterUrl: POSTER_ARABIC_DRAMA,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_BLAZES,
    isFeatured: 0,
    viewsCount: 28900,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'البيت الكبير', durationMins: 43, synopsis: 'اجتماع العائلة الكبير لإعلان المشروع الجديد.', streamUrl: STREAM_MP4_BLAZES },
          { episodeNumber: 2, titleAr: 'رياح التغيير', durationMins: 42, synopsis: 'صراع الأجيال بين الحفاظ على التقاليد والابتكار.', streamUrl: STREAM_MP4_JOY },
          { episodeNumber: 3, titleAr: 'شاطئ الأمل', durationMins: 44, synopsis: 'مصالحة دافئة تعيد الوئام إلى الأسرة.', streamUrl: STREAM_MP4_FUN },
        ],
      },
    ],
  },

  // ================= FOREIGN SUBTITLED MOVIES =================
  {
    slug: 'orbital-storm',
    titleAr: 'مدار العاصفة',
    titleOrig: 'Orbital Storm',
    kind: 'movie',
    origin: 'foreign',
    genre: 'scifi',
    year: 2025,
    durationMins: 136,
    rating: 9.0,
    quality: '4K UHD',
    country: 'US',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Denis Vance',
    castText: 'Marcus Sterling, Elena Vance, Kenji Sato',
    synopsis: 'طاقم محطة مدارية يواجه عاصفة شمسية غير مسبوقة تهدد بقطع الاتصال مع الأرض، في ملحمة بقاء مذهلة بصرياً.',
    posterUrl: POSTER_SCIFI_ACTION,
    backdropUrl: POSTER_UFO_HORIZON,
    streamUrl: STREAM_MP4_TEARS,
    isFeatured: 1,
    viewsCount: 55400,
  },
  {
    slug: 'tears-of-steel-ar',
    titleAr: 'دموع الفولاذ',
    titleOrig: 'Tears of Steel',
    kind: 'movie',
    origin: 'foreign',
    genre: 'scifi',
    year: 2024,
    durationMins: 96,
    rating: 8.6,
    quality: '4K UHD',
    country: 'NL',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Ian Hubert',
    castText: 'Derek de Lint, Sergio Hasselbaink, Rogier Schippers',
    synopsis: 'في أمستردام المستقبلية، يسعى فريق من العلماء والمحاربين إلى استعادة الذكريات المفقودة وإنقاذ المدينة من سيطرة الآلات.',
    posterUrl: POSTER_COSMOS_EXO,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_HLS_TEARS,
    isFeatured: 0,
    viewsCount: 38100,
  },
  {
    slug: 'silent-cipher',
    titleAr: 'الشفرة الصامتة',
    titleOrig: 'The Silent Cipher',
    kind: 'movie',
    origin: 'foreign',
    genre: 'thriller',
    year: 2025,
    durationMins: 119,
    rating: 8.8,
    quality: '1080p FHD',
    country: 'GB',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Arthur Pendelton',
    castText: 'Clara Oswald, Julian Vance, Idris Cole',
    synopsis: 'محقق جنائي في لندن الماطرة يفك رموز سلسلة ألغاز رقمية تقوده إلى مؤامرة دولية معقدة.',
    posterUrl: POSTER_CRIME_THRILLER,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_ESCAPES,
    isFeatured: 0,
    viewsCount: 34200,
  },
  {
    slug: 'jupiter-odyssey',
    titleAr: 'أوديسا المشتري',
    titleOrig: 'Jupiter Odyssey',
    kind: 'movie',
    origin: 'foreign',
    genre: 'scifi',
    year: 2024,
    durationMins: 142,
    rating: 8.9,
    quality: '4K UHD',
    country: 'US',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Nolan Brooks',
    castText: 'Liam Mercer, Sofia Lindqvist, Omar Sharif Jr.',
    synopsis: 'بعثة استكشافية تقترب من أقمار المشتري الجليدية لتكتشف إشارات غامضة تغير مفهوم البشرية عن الكون.',
    posterUrl: POSTER_COSMOS_JUPITER,
    backdropUrl: POSTER_COSMOS_NEBULA,
    streamUrl: STREAM_MP4_ELEPHANTS,
    isFeatured: 0,
    viewsCount: 41000,
  },
  {
    slug: 'dawn-runner',
    titleAr: 'عدّاء الفجر',
    titleOrig: 'Dawn Runner',
    kind: 'movie',
    origin: 'foreign',
    genre: 'action',
    year: 2025,
    durationMins: 114,
    rating: 8.5,
    quality: '1080p FHD',
    country: 'FR',
    languageLabel: 'الفرنسية / الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Luc Moreau',
    castText: 'Vincent Cassel, Camille Laurent',
    synopsis: 'مطاردات حابسة للأنفاس عبر جبال الألب والطرق السريعة لاستعادة حقيبة مشفرة قبل شروق الشمس.',
    posterUrl: POSTER_SCIFI_ACTION,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_BULLRUN,
    isFeatured: 0,
    viewsCount: 29400,
  },
  {
    slug: 'sintel-legend-sub',
    titleAr: 'أسطورة سينتل والتنين',
    titleOrig: 'Sintel: Dragon Quest',
    kind: 'movie',
    origin: 'foreign',
    genre: 'family',
    year: 2024,
    durationMins: 94,
    rating: 8.7,
    quality: '1080p FHD',
    country: 'DE',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Colin Levy',
    castText: 'Halina Reijn, Thom Hoffman',
    synopsis: 'رحلة ملحمية لشابة شجاعة تعبر الصحاري والمدن المنسية بحثاً عن رفيقها التنين الصغير.',
    posterUrl: POSTER_FAMILY_ANIM,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_SINTEL,
    isFeatured: 0,
    viewsCount: 32500,
  },
  {
    slug: 'cosmos-deep-pillars',
    titleAr: 'أعمدة السديم: أسرار المجرات',
    titleOrig: 'Pillars of the Cosmos',
    kind: 'movie',
    origin: 'foreign',
    genre: 'documentary',
    year: 2025,
    durationMins: 92,
    rating: 9.3,
    quality: '4K UHD',
    country: 'US',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Dr. Carl Hollis',
    castText: 'تقديم: فريق مرصد جيمس ويب',
    synopsis: 'جولة بصرية مبهرة في أعماق السدم الكونية وحلقات زحل والكواكب الخارجية بتقنية التصوير الفلكي فائق الدقة.',
    posterUrl: POSTER_COSMOS_NEBULA,
    backdropUrl: POSTER_COSMOS_SATURN,
    streamUrl: STREAM_HLS_APPLE_BIP,
    isFeatured: 0,
    viewsCount: 44700,
  },

  // ================= FOREIGN SUBTITLED SERIES =================
  {
    slug: 'galaxy-pioneers-series',
    titleAr: 'رواد المجرة',
    titleOrig: 'Galaxy Pioneers',
    kind: 'series',
    origin: 'foreign',
    genre: 'scifi',
    year: 2025,
    durationMins: 52,
    rating: 9.1,
    quality: '4K UHD',
    country: 'US',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Jonathan Cross',
    castText: 'Hannah Reid, David Kim, Lucas Thorne',
    synopsis: 'أول مستعمرة بشرية في حافة النظام الشمسي تواجه أسراراً كونية قديمة ومنافسات سياسية محتدمة بين المحطات.',
    posterUrl: POSTER_UFO_SKY,
    backdropUrl: POSTER_UFO_HORIZON,
    streamUrl: STREAM_HLS_TEARS,
    isFeatured: 1,
    viewsCount: 52100,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'الإقلاع الأول', durationMins: 54, synopsis: 'انطلاق سفينة الاستكشاف الكبرى نحو المدار الخارجي.', streamUrl: STREAM_HLS_TEARS },
          { episodeNumber: 2, titleAr: 'إشارة من زحل', durationMins: 49, synopsis: 'التقاط موجة راديوية منتظمة قرب حلقات زحل.', streamUrl: STREAM_MP4_TEARS },
          { episodeNumber: 3, titleAr: 'الأفق الأزرق', durationMins: 51, synopsis: 'هبوط اضطراري على قمر محيطي مجهول.', streamUrl: STREAM_MP4_ELEPHANTS },
          { episodeNumber: 4, titleAr: 'عودة الأسطول', durationMins: 55, synopsis: 'مواجهة حاسمة تحدد مصير المستعمرة.', streamUrl: STREAM_MP4_SINTEL },
        ],
      },
      {
        seasonNumber: 2,
        episodes: [
          { episodeNumber: 1, titleAr: 'المدار السابع', durationMins: 52, synopsis: 'اكتشاف بوابة كونية جديدة خلف مدار نبتون.', streamUrl: STREAM_MP4_BLAZES },
          { episodeNumber: 2, titleAr: 'عاصفة النيزك', durationMins: 50, synopsis: 'سباق لإنقاذ المحطة من حقل نيازك متسارع.', streamUrl: STREAM_MP4_ESCAPES },
        ],
      },
    ],
  },
  {
    slug: 'harbor-files-series',
    titleAr: 'ملفات الميناء الغامض',
    titleOrig: 'Harbor Files',
    kind: 'series',
    origin: 'foreign',
    genre: 'thriller',
    year: 2024,
    durationMins: 48,
    rating: 8.7,
    quality: '1080p FHD',
    country: 'GB',
    languageLabel: 'الإنجليزية',
    dubbingOrSub: 'مترجم للعربية',
    director: 'Sarah Jenkins',
    castText: 'Matthew Rhys, Gemma Chan',
    synopsis: 'وحدة تحقيقات بحرية تلاحق سلسلة اختفاءات غامضة لسفن شحن في بحر الشمال.',
    posterUrl: POSTER_CRIME_THRILLER,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_ESCAPES,
    isFeatured: 0,
    viewsCount: 33400,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'الضباب الكثيف', durationMins: 48, synopsis: 'العثور على سفينة مهجورة قرب الرصيف الرابع.', streamUrl: STREAM_MP4_ESCAPES },
          { episodeNumber: 2, titleAr: 'الصندوق الأسود', durationMins: 47, synopsis: 'تحليل تسجيلات الرادار يكشف حقيقة صادمة.', streamUrl: STREAM_MP4_MELTDOWNS },
          { episodeNumber: 3, titleAr: 'رصيف منتصف الليل', durationMins: 50, synopsis: 'مواجهة أخيرة وسط العاصفة البحرية.', streamUrl: STREAM_MP4_TEARS },
        ],
      },
    ],
  },

  // ================= DUBBED MOVIES & SERIES =================
  {
    slug: 'bosphorus-citadel-dubbed',
    titleAr: 'قلعة البوسفور (مدبلج)',
    titleOrig: 'Boğaziçi Kalesi',
    kind: 'series',
    origin: 'dubbed',
    genre: 'history',
    year: 2025,
    durationMins: 52,
    rating: 9.3,
    quality: '4K UHD',
    country: 'TR',
    languageLabel: 'التركية (مدبلج للعربية)',
    dubbingOrSub: 'مدبلج باللغة العربية الفصحى',
    director: 'مراد يلدريم',
    castText: 'بوراك أوزجيفيت، إنجين ألتان، إسراء بيلغيتش',
    synopsis: 'ملحمة تاريخية تركية مدبلجة بالكامل للعربية الفصحى تروي صراعات القلعة الساحلية والتحالفات الكبرى لحماية طرق التجارة البحرية.',
    posterUrl: POSTER_DUBBED_EPIC,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_SINTEL,
    isFeatured: 1,
    viewsCount: 71200,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'أسوار القلعة — مدبلج', durationMins: 54, synopsis: 'تولي القائد الجديد حماية الحصن البحري في لحظة حرجة.', streamUrl: STREAM_MP4_SINTEL },
          { episodeNumber: 2, titleAr: 'تحالف المضيق — مدبلج', durationMins: 51, synopsis: 'مفاوضات سرية في الميناء لمنع حصار السفن.', streamUrl: STREAM_HLS_TEARS },
          { episodeNumber: 3, titleAr: 'راية الفجر — مدبلج', durationMins: 53, synopsis: 'معركة بحرية حاسمة تغير موازين القوى.', streamUrl: STREAM_MP4_TEARS },
          { episodeNumber: 4, titleAr: 'عهد السلطان — مدبلج', durationMins: 55, synopsis: 'كشف الخيانة الداخلية وترسيخ العدالة.', streamUrl: STREAM_MP4_BLAZES },
        ],
      },
      {
        seasonNumber: 2,
        episodes: [
          { episodeNumber: 1, titleAr: 'الأفق الذهبي — مدبلج', durationMins: 52, synopsis: 'بداية الموسم الثاني بتوسع الأسطول البحري.', streamUrl: STREAM_MP4_ESCAPES },
          { episodeNumber: 2, titleAr: 'بوابة الشرق — مدبلج', durationMins: 54, synopsis: 'مهمة دبلوماسية محفوفة بالمخاطر.', streamUrl: STREAM_MP4_FUN },
        ],
      },
    ],
  },
  {
    slug: 'istanbul-promise-dubbed',
    titleAr: 'وعد إسطنبول (مدبلج)',
    titleOrig: 'İstanbul Sözü',
    kind: 'series',
    origin: 'dubbed',
    genre: 'drama',
    year: 2024,
    durationMins: 46,
    rating: 8.8,
    quality: '1080p FHD',
    country: 'TR',
    languageLabel: 'التركية (مدبلج للعربية)',
    dubbingOrSub: 'مدبلج باللهجة السورية',
    director: 'زينب غوناي',
    castText: 'كيفانش تاتليتوغ، بيرين سات، كرم بورسين',
    synopsis: 'دراما رومانسية واجتماعية تركية مدبلجة، تجمع بين طبيبة طموحة ومهندس معماري وسط أسرار عائلية تعود لعقدين.',
    posterUrl: POSTER_ARABIC_DRAMA,
    backdropUrl: POSTER_DUBBED_EPIC,
    streamUrl: STREAM_MP4_JOY,
    isFeatured: 0,
    viewsCount: 53400,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'اللقاء الأول — مدبلج', durationMins: 46, synopsis: 'صدفة في عبّارة البوسفور تقلب حياتهما.', streamUrl: STREAM_MP4_JOY },
          { episodeNumber: 2, titleAr: 'بيت التلة — مدبلج', durationMins: 45, synopsis: 'ظهور وثيقة عائلية تثير الجدل.', streamUrl: STREAM_MP4_FUN },
          { episodeNumber: 3, titleAr: 'أوراق الخريف — مدبلج', durationMins: 47, synopsis: 'قرار مصيري يضع الحب أمام اختبار الثقة.', streamUrl: STREAM_MP4_SINTEL },
        ],
      },
    ],
  },
  {
    slug: 'sky-observatory-dubbed',
    titleAr: 'أبطال المرصد السماوي (مدبلج)',
    titleOrig: 'Sky Observatory Guardians',
    kind: 'movie',
    origin: 'dubbed',
    genre: 'family',
    year: 2025,
    durationMins: 98,
    rating: 9.0,
    quality: '4K UHD',
    country: 'JP',
    languageLabel: 'اليابانية (مدبلج للعربية)',
    dubbingOrSub: 'مدبلج للعربية — أنيميشن عائلي',
    director: 'هاروكي ميزانو',
    castText: 'أداء صوتي عربي: رشا رزق، طارق العربي طرقان، أمل حويجة',
    synopsis: 'فيلم أنيميشن عائلي ساحر مدبلج للعربية؛ يكتشف مستكشف شاب مرصداً طائراً فوق الكثبان السماوية لإنقاذ خريطة النجوم.',
    posterUrl: POSTER_FAMILY_ANIM,
    backdropUrl: POSTER_UFO_SKY,
    streamUrl: STREAM_MP4_BUNNY,
    isFeatured: 1,
    viewsCount: 49800,
  },
  {
    slug: 'seoul-2099-dubbed',
    titleAr: 'سيول 2099 (مدبلج)',
    titleOrig: 'Seoul 2099',
    kind: 'series',
    origin: 'dubbed',
    genre: 'scifi',
    year: 2025,
    durationMins: 48,
    rating: 8.9,
    quality: '4K UHD',
    country: 'KR',
    languageLabel: 'الكورية (مدبلج للعربية)',
    dubbingOrSub: 'مدبلج للعربية الفصحى',
    director: 'بارك جونغ هو',
    castText: 'لي جونغ جاي، هان سو هي، غونغ يو',
    synopsis: 'سلسلة خيال علمي كورية مدبلجة تدور في مدينة ذكية تتحكم بها شبكات الذكاء الصناعي، حيث يسعى مبرمج شاب لكشف الحقيقة.',
    posterUrl: POSTER_SCIFI_ACTION,
    backdropUrl: HERO_CINEMA_BACKDROP,
    streamUrl: STREAM_MP4_TEARS,
    isFeatured: 0,
    viewsCount: 46100,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'البروتوكول صفر — مدبلج', durationMins: 49, synopsis: 'اختراق أولي يكشف خوارزمية خفية في برج سيول.', streamUrl: STREAM_MP4_TEARS },
          { episodeNumber: 2, titleAr: 'الشبح الرقمي — مدبلج', durationMins: 47, synopsis: 'مطاردة في الأنفاق المغناطيسية.', streamUrl: STREAM_MP4_MELTDOWNS },
          { episodeNumber: 3, titleAr: 'فجر الحرية — مدبلج', durationMins: 51, synopsis: 'استعادة السيطرة على الشبكة المركزية.', streamUrl: STREAM_HLS_TEARS },
        ],
      },
    ],
  },
  {
    slug: 'cloud-kingdom-dubbed',
    titleAr: 'مملكة الغيوم (مدبلج)',
    titleOrig: 'Kingdom of Clouds',
    kind: 'movie',
    origin: 'dubbed',
    genre: 'family',
    year: 2024,
    durationMins: 91,
    rating: 8.6,
    quality: '1080p FHD',
    country: 'FR',
    languageLabel: 'الفرنسية (مدبلج للعربية)',
    dubbingOrSub: 'مدبلج للعربية',
    director: 'جان لوك مارتن',
    castText: 'دبلجة استوديوهات قيصر العربية',
    synopsis: 'مغامرة كرتونية ممتعة لجميع أفراد العائلة عن أصدقاء يحلقون بمنطاد سماوي لإعادة المطر إلى قريتهم.',
    posterUrl: POSTER_FAMILY_ANIM,
    backdropUrl: POSTER_UFO_SKY,
    streamUrl: STREAM_MP4_BUNNY,
    isFeatured: 0,
    viewsCount: 31700,
  },
  {
    slug: 'blade-of-dawn-anime-dubbed',
    titleAr: 'نصل الفجر — أنمي (مدبلج)',
    titleOrig: 'Blade of Dawn',
    kind: 'series',
    origin: 'dubbed',
    genre: 'action',
    year: 2025,
    durationMins: 26,
    rating: 9.1,
    quality: '1080p FHD',
    country: 'JP',
    languageLabel: 'اليابانية (مدبلج للعربية)',
    dubbingOrSub: 'مدبلج للعربية — أنمي',
    director: 'ماكوتو تاكاهاشي',
    castText: 'أداء صوتي عربي متكامل',
    synopsis: 'أنمي أكشن ومغامرات مدبلج للعربية يتابع رحلة مبارز شاب لحماية بوابة النجوم من غزاة الظلال.',
    posterUrl: POSTER_DUBBED_EPIC,
    backdropUrl: POSTER_COSMOS_NEBULA,
    streamUrl: STREAM_MP4_SINTEL,
    isFeatured: 0,
    viewsCount: 58900,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          { episodeNumber: 1, titleAr: 'قسم المبارز — مدبلج', durationMins: 25, synopsis: 'الحلقة الافتتاحية وبداية التدريب في الجبل.', streamUrl: STREAM_MP4_SINTEL },
          { episodeNumber: 2, titleAr: 'اختبار البوابة — مدبلج', durationMins: 24, synopsis: 'مواجهة الحارس المعدني الأول.', streamUrl: STREAM_MP4_BLAZES },
          { episodeNumber: 3, titleAr: 'سيف السماء — مدبلج', durationMins: 26, synopsis: 'توحيد القوى لصد الهجوم الكبير.', streamUrl: STREAM_MP4_ESCAPES },
        ],
      },
    ],
  },
];

export function ensureVodSeeded(): void {
  const flag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'caesar_vod_catalog_seeded_v1'")
    .get() as { value: string } | undefined;

  if (flag) return;

  const insertTitle = db.prepare(`
    INSERT OR IGNORE INTO vod_titles (
      slug, title_ar, title_orig, kind, origin, origin_label, genre, genre_label,
      year, duration_mins, rating, quality, country, language_label, dubbing_or_sub,
      director, cast_text, synopsis, poster_url, backdrop_url, stream_url, subtitle_url,
      is_featured, views_count, sort_order, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const insertEpisode = db.prepare(`
    INSERT OR IGNORE INTO vod_episodes (
      vod_id, season_number, episode_number, title_ar, duration_mins,
      synopsis, stream_url, subtitle_url, thumbnail_url, quality
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const runSeed = db.transaction(() => {
    VOD_SEED_ITEMS.forEach((item, idx) => {
      insertTitle.run(
        item.slug,
        item.titleAr,
        item.titleOrig,
        item.kind,
        item.origin,
        ORIGIN_LABELS[item.origin],
        item.genre,
        getGenreLabel(item.genre),
        item.year,
        item.durationMins,
        item.rating,
        item.quality,
        item.country,
        item.languageLabel,
        item.dubbingOrSub,
        item.director,
        item.castText,
        item.synopsis,
        item.posterUrl,
        item.backdropUrl,
        item.streamUrl,
        `/api/tv/vod/subtitles/${item.slug}.vtt`,
        item.isFeatured,
        item.viewsCount,
        idx + 1
      );

      if (item.seasons && item.seasons.length > 0) {
        const row = db
          .prepare('SELECT id FROM vod_titles WHERE slug = ?')
          .get(item.slug) as { id: number } | undefined;
        if (row) {
          for (const season of item.seasons) {
            for (const ep of season.episodes) {
              insertEpisode.run(
                row.id,
                season.seasonNumber,
                ep.episodeNumber,
                ep.titleAr,
                ep.durationMins,
                ep.synopsis,
                ep.streamUrl,
                `/api/tv/vod/subtitles/${item.slug}.vtt?s=${season.seasonNumber}&e=${ep.episodeNumber}`,
                item.backdropUrl || item.posterUrl,
                item.quality
              );
            }
          }
        }
      }
    });

    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label) VALUES ('caesar_vod_catalog_seeded_v1', '1', 'تفعيل مكتبة قيصر TV للأفلام والمسلسلات العربية والعالمية والمدبلجة')"
    ).run();
  });

  runSeed();
}

interface VodTitleDbRow {
  id: number;
  slug: string;
  title_ar: string;
  title_orig: string;
  kind: 'movie' | 'series';
  origin: 'arabic' | 'foreign' | 'dubbed';
  origin_label: string;
  genre: string;
  genre_label: string;
  year: number;
  duration_mins: number;
  rating: number;
  quality: string;
  country: string;
  language_label: string;
  dubbing_or_sub: string;
  director: string;
  cast_text: string;
  synopsis: string;
  poster_url: string;
  backdrop_url: string;
  stream_url: string;
  subtitle_url: string;
  is_featured: number;
  views_count: number;
  seasons_count?: number;
  episodes_count?: number;
}

function mapVodRow(row: VodTitleDbRow) {
  return {
    id: row.id,
    slug: row.slug,
    titleAr: row.title_ar,
    titleOrig: row.title_orig,
    kind: row.kind,
    origin: row.origin,
    originLabel: row.origin_label || ORIGIN_LABELS[row.origin],
    genre: row.genre,
    genreLabel: row.genre_label || getGenreLabel(row.genre),
    year: row.year,
    durationMins: row.duration_mins,
    rating: Number(row.rating),
    quality: row.quality,
    country: row.country,
    languageLabel: row.language_label,
    dubbingOrSub: row.dubbing_or_sub,
    director: row.director,
    castText: row.cast_text,
    synopsis: row.synopsis,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    streamUrl: row.stream_url,
    subtitleUrl: row.subtitle_url,
    isFeatured: row.is_featured === 1,
    viewsCount: row.views_count,
    seasonsCount: row.seasons_count ?? 0,
    episodesCount: row.episodes_count ?? 0,
  };
}

export function queryVodCatalog(params: {
  kind?: string;
  origin?: string;
  genre?: string;
  q?: string;
  sort?: string;
  page?: number;
  limit?: number;
}) {
  ensureVodSeeded();

  const allRows = db
    .prepare(
      `SELECT v.*,
              (SELECT COUNT(DISTINCT e.season_number) FROM vod_episodes e WHERE e.vod_id = v.id) as seasons_count,
              (SELECT COUNT(*) FROM vod_episodes e WHERE e.vod_id = v.id) as episodes_count
       FROM vod_titles v
       WHERE v.is_active = 1
       ORDER BY v.is_featured DESC, v.sort_order ASC, v.id DESC`
    )
    .all() as VodTitleDbRow[];

  const mappedAll = allRows.map(mapVodRow);

  const countsByKind = {
    all: mappedAll.length,
    movie: mappedAll.filter((i) => i.kind === 'movie').length,
    series: mappedAll.filter((i) => i.kind === 'series').length,
  };

  const kindFilter = params.kind === 'movie' || params.kind === 'series' ? params.kind : 'all';
  const kindBase = kindFilter === 'all' ? mappedAll : mappedAll.filter((i) => i.kind === kindFilter);

  const countsByOrigin = {
    all: kindBase.length,
    arabic: kindBase.filter((i) => i.origin === 'arabic').length,
    foreign: kindBase.filter((i) => i.origin === 'foreign').length,
    dubbed: kindBase.filter((i) => i.origin === 'dubbed').length,
  };

  const originFilter =
    params.origin === 'arabic' || params.origin === 'foreign' || params.origin === 'dubbed'
      ? params.origin
      : 'all';
  const originBase =
    originFilter === 'all' ? kindBase : kindBase.filter((i) => i.origin === originFilter);

  const countsByGenre: Record<string, number> = { all: originBase.length };
  for (const item of originBase) {
    countsByGenre[item.genre] = (countsByGenre[item.genre] ?? 0) + 1;
  }

  const genreFilter = params.genre && params.genre !== 'all' ? params.genre : '';
  const query = (params.q || '').trim().toLowerCase();

  let filtered = originBase;
  if (genreFilter) {
    filtered = filtered.filter((i) => i.genre === genreFilter);
  }
  if (query) {
    filtered = filtered.filter(
      (i) =>
        i.titleAr.toLowerCase().includes(query) ||
        i.titleOrig.toLowerCase().includes(query) ||
        i.director.toLowerCase().includes(query) ||
        i.castText.toLowerCase().includes(query) ||
        i.genreLabel.toLowerCase().includes(query) ||
        i.originLabel.toLowerCase().includes(query)
    );
  }

  const sortMode = params.sort || 'featured';
  if (sortMode === 'rating') {
    filtered = [...filtered].sort((a, b) => b.rating - a.rating || b.viewsCount - a.viewsCount);
  } else if (sortMode === 'latest') {
    filtered = [...filtered].sort((a, b) => b.year - a.year || b.id - a.id);
  } else if (sortMode === 'views') {
    filtered = [...filtered].sort((a, b) => b.viewsCount - a.viewsCount);
  }

  const limit = Math.min(Math.max(params.limit ?? 36, 6), 100);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(params.page ?? 1, 1), totalPages);
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  const featured = mappedAll.filter((i) => i.isFeatured).slice(0, 6);

  return {
    items,
    featured,
    total,
    page,
    totalPages,
    countsByKind,
    countsByOrigin,
    countsByGenre,
    genres: VOD_GENRES,
    origins: VOD_ORIGINS,
  };
}

export function getVodTitleDetail(idOrSlug: string) {
  ensureVodSeeded();
  const isNumeric = /^\d+$/.test(idOrSlug);
  const row = (
    isNumeric
      ? db
          .prepare(
            `SELECT v.*,
                    (SELECT COUNT(DISTINCT e.season_number) FROM vod_episodes e WHERE e.vod_id = v.id) as seasons_count,
                    (SELECT COUNT(*) FROM vod_episodes e WHERE e.vod_id = v.id) as episodes_count
             FROM vod_titles v WHERE v.id = ? AND v.is_active = 1`
          )
          .get(Number(idOrSlug))
      : db
          .prepare(
            `SELECT v.*,
                    (SELECT COUNT(DISTINCT e.season_number) FROM vod_episodes e WHERE e.vod_id = v.id) as seasons_count,
                    (SELECT COUNT(*) FROM vod_episodes e WHERE e.vod_id = v.id) as episodes_count
             FROM vod_titles v WHERE v.slug = ? AND v.is_active = 1`
          )
          .get(idOrSlug)
  ) as VodTitleDbRow | undefined;

  if (!row) return null;

  db.prepare('UPDATE vod_titles SET views_count = views_count + 1 WHERE id = ?').run(row.id);

  const epRows = db
    .prepare(
      `SELECT id, vod_id, season_number, episode_number, title_ar, duration_mins, synopsis, stream_url, subtitle_url, thumbnail_url, quality
       FROM vod_episodes
       WHERE vod_id = ?
       ORDER BY season_number ASC, episode_number ASC`
    )
    .all(row.id) as Array<{
    id: number;
    vod_id: number;
    season_number: number;
    episode_number: number;
    title_ar: string;
    duration_mins: number;
    synopsis: string;
    stream_url: string;
    subtitle_url: string;
    thumbnail_url: string;
    quality: string;
  }>;

  const episodes = epRows.map((e) => ({
    id: e.id,
    vodId: e.vod_id,
    seasonNumber: e.season_number,
    episodeNumber: e.episode_number,
    titleAr: e.title_ar,
    durationMins: e.duration_mins,
    synopsis: e.synopsis,
    streamUrl: e.stream_url,
    subtitleUrl: e.subtitle_url,
    thumbnailUrl: e.thumbnail_url,
    quality: e.quality,
  }));

  const relatedRows = db
    .prepare(
      `SELECT v.*,
              (SELECT COUNT(DISTINCT e.season_number) FROM vod_episodes e WHERE e.vod_id = v.id) as seasons_count,
              (SELECT COUNT(*) FROM vod_episodes e WHERE e.vod_id = v.id) as episodes_count
       FROM vod_titles v
       WHERE v.is_active = 1 AND v.id != ? AND (v.genre = ? OR v.origin = ?)
       ORDER BY CASE WHEN v.genre = ? THEN 0 ELSE 1 END, v.rating DESC
       LIMIT 6`
    )
    .all(row.id, row.genre, row.origin, row.genre) as VodTitleDbRow[];

  return {
    item: {
      ...mapVodRow(row),
      episodes,
    },
    related: relatedRows.map(mapVodRow),
  };
}

export function buildVodArabicVtt(slug: string, seasonStr?: string, epStr?: string): string {
  ensureVodSeeded();
  const row = db
    .prepare('SELECT title_ar, origin_label, genre_label, synopsis FROM vod_titles WHERE slug = ?')
    .get(slug) as
    | { title_ar: string; origin_label: string; genre_label: string; synopsis: string }
    | undefined;

  const title = row?.title_ar || 'قيصر سينما TV';
  const subTitle =
    seasonStr && epStr ? `الموسم ${seasonStr} · الحلقة ${epStr}` : row?.origin_label || 'عرض خاص';
  const line3 = row?.synopsis?.slice(0, 90) || 'مشاهدة ممتعة بدقة عالية عبر منصة قيصر TV.';

  return [
    'WEBVTT',
    '',
    '00:00:01.000 --> 00:00:06.000',
    `قيصر TV — ${title}`,
    '',
    '00:00:06.500 --> 00:00:12.000',
    `${subTitle} · ${row?.genre_label || 'سينما'}`,
    '',
    '00:00:12.500 --> 00:00:20.000',
    line3,
    '',
    '00:00:21.000 --> 00:00:28.000',
    'الترجمة العربية الاحترافية مفعلة عبر مشغل قيصر.',
    '',
  ].join('\n');
}

export function createVodTitleAdmin(payload: {
  titleAr: string;
  titleOrig?: string;
  kind: 'movie' | 'series';
  origin: 'arabic' | 'foreign' | 'dubbed';
  genre: string;
  year?: number;
  durationMins?: number;
  rating?: number;
  quality?: string;
  country?: string;
  director?: string;
  castText?: string;
  synopsis?: string;
  posterUrl?: string;
  streamUrl: string;
  isFeatured?: boolean;
}): number {
  ensureVodSeeded();
  const safeStream = isBasicSafeHttpUrl(payload.streamUrl) ? payload.streamUrl.trim() : STREAM_MP4_SINTEL;
  const fallbackPoster =
    payload.origin === 'arabic'
      ? POSTER_ARABIC_DRAMA
      : payload.origin === 'dubbed'
      ? POSTER_DUBBED_EPIC
      : POSTER_SCIFI_ACTION;

  const poster =
    payload.posterUrl && (payload.posterUrl.startsWith('/src/') || isBasicSafeHttpUrl(payload.posterUrl))
      ? payload.posterUrl.trim()
      : fallbackPoster;

  const slug = `vod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const validGenre = VOD_GENRES.some((g) => g.key === payload.genre && g.key !== 'all')
    ? payload.genre
    : 'drama';

  const dubbingOrSub =
    payload.origin === 'arabic'
      ? 'إنتاج عربي أصلي'
      : payload.origin === 'dubbed'
      ? 'مدبلج للعربية'
      : 'مترجم للعربية';

  const languageLabel =
    payload.origin === 'arabic' ? 'العربية' : payload.origin === 'dubbed' ? 'مدبلج للعربية' : 'أجنبية';

  const info = db
    .prepare(
      `INSERT INTO vod_titles (
        slug, title_ar, title_orig, kind, origin, origin_label, genre, genre_label,
        year, duration_mins, rating, quality, country, language_label, dubbing_or_sub,
        director, cast_text, synopsis, poster_url, backdrop_url, stream_url, subtitle_url,
        is_featured, views_count, sort_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 1)`
    )
    .run(
      slug,
      payload.titleAr.trim().slice(0, 140),
      (payload.titleOrig || '').trim().slice(0, 140),
      payload.kind,
      payload.origin,
      ORIGIN_LABELS[payload.origin],
      validGenre,
      getGenreLabel(validGenre),
      payload.year || new Date().getFullYear(),
      payload.durationMins || (payload.kind === 'series' ? 45 : 115),
      Math.min(10, Math.max(1, payload.rating || 8.5)),
      (payload.quality || '1080p FHD').slice(0, 24),
      (payload.country || 'SY').toUpperCase().slice(0, 6),
      languageLabel,
      dubbingOrSub,
      (payload.director || 'استوديوهات قيصر').slice(0, 100),
      (payload.castText || 'نخبة من النجوم').slice(0, 200),
      (payload.synopsis || 'عمل سينمائي متاح للمشاهدة المباشرة عبر مكتبة قيصر TV.').slice(0, 600),
      poster,
      HERO_CINEMA_BACKDROP,
      safeStream,
      `/api/tv/vod/subtitles/${slug}.vtt`,
      payload.isFeatured ? 1 : 0
    );

  const vodId = Number(info.lastInsertRowid);
  if (payload.kind === 'series') {
    db.prepare(
      `INSERT INTO vod_episodes (
        vod_id, season_number, episode_number, title_ar, duration_mins,
        synopsis, stream_url, subtitle_url, thumbnail_url, quality
      ) VALUES (?, 1, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      vodId,
      'الحلقة الأولى',
      payload.durationMins || 45,
      payload.synopsis || 'الحلقة الافتتاحية.',
      safeStream,
      `/api/tv/vod/subtitles/${slug}.vtt?s=1&e=1`,
      HERO_CINEMA_BACKDROP,
      payload.quality || '1080p FHD'
    );
  }

  return vodId;
}
