import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutGrid,
  Maximize2,
  Play,
  Pause,
  Rows3,
  Search,
  Sparkles,
  Telescope,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { UfoSaucerIcon } from './UfoMotif';

type CosmosCategory = 'all' | 'galaxies' | 'planets' | 'nebulae' | 'favorites';

interface CosmicObject {
  id: string;
  title: string;
  catalogCode: string;
  category: 'galaxies' | 'planets' | 'nebulae';
  categoryLabel: string;
  distance: string;
  diameter: string;
  constellationOrOrbit: string;
  composition: string;
  imageUrl: string;
  featuredWide?: boolean;
  summary: string;
  observatoryNotes: string;
}

const COSMIC_COLLECTION: CosmicObject[] = [
  {
    id: 'ufo-sky-orbit',
    title: 'دورية الصحون الطائرة فوق الكوكب السماوي',
    catalogCode: 'UFO-SKY · ORBIT 07',
    category: 'planets',
    categoryLabel: 'الكواكب',
    distance: 'مدار الغلاف الجوي العلوي',
    diameter: 'أسطول استطلاع فضائي',
    constellationOrOrbit: 'الطبقة الستراتوسفيرية السماوية',
    composition: 'سبائك تيتانيوم مصقولة وسحب سيان مضيئة',
    imageUrl: '/src/assets/images/ufo_cosmos_horizon_1795323638525.jpg',
    featuredWide: true,
    summary:
      'لقطة مدارية لمركبتي UFO فضائيتين تنزلقان بصمت فوق غيوم سماوية مضيئة وهالة زرقاء صافية على حافة الفضاء العميق.',
    observatoryNotes:
      'تعكس الهياكل المعدنية المصقولة للصحون الطائرة ضوء السماء السماوية النقي مع انبعاث خافت في الطبقة السفلية.',
  },
  {
    id: 'andromeda-m31',
    title: 'مجرة المرأة المسلسلة الحلزونية',
    catalogCode: 'M31 · NGC 224',
    category: 'galaxies',
    categoryLabel: 'المجرات',
    distance: '2.54 مليون سنة ضوئية',
    diameter: '152,000 سنة ضوئية',
    constellationOrOrbit: 'كوكبة المرأة المسلسلة',
    composition: 'أكثر من تريليون نجم وأذرع غبارية مضيئة',
    imageUrl: '/src/assets/images/cosmos_spiral_galaxy_1795311141731.jpg',
    summary:
      'أقرب مجرة حلزونية عملاقة إلى درب التبانة، تتألق بنواتها الكثيفة وأذرعها اللولبية الغنية بمناطق ولادة النجوم الجديدة.',
    observatoryNotes:
      'تظهر الأذرع الخارجية تدرجات دقيقة بين السدم العنقودية الشابة وحزم الغبار الداكنة التي تلتف بانسيابية حول القلب المجري الساطع.',
  },
  {
    id: 'saturn-rings',
    title: 'كوكب زحل ونظام الحلقات الجليدية',
    catalogCode: 'SOL-VI · كوكب غازي',
    category: 'planets',
    categoryLabel: 'الكواكب',
    distance: '1.43 مليار كم من الشمس',
    diameter: '116,460 كم',
    constellationOrOrbit: 'المدار السادس · النظام الشمسي',
    composition: 'هيدروجين وهيليوم مع حلقات جليد مائي نقي',
    imageUrl: '/src/assets/images/cosmos_saturn_rings_1795311142495.jpg',
    summary:
      'جوهرة النظام الشمسي بحلقاته المتعددة شديدة الحدة، حيث تلقي أشعة الشمس الجانبية ظلالاً حاسمة تكشف البنية الطبقية الدقيقة للحلقات.',
    observatoryNotes:
      'تمتد الحلقات الرئيسية لمئات الآلاف من الكيلومترات بسماكة لا تتجاوز بضع عشرات من الأمتار في بعض نطاقاتها.',
  },
  {
    id: 'jupiter-great-spot',
    title: 'المشتري وعاصفة البقعة الحمراء',
    catalogCode: 'SOL-V · عملاق غازي',
    category: 'planets',
    categoryLabel: 'الكواكب',
    distance: '778 مليون كم من الشمس',
    diameter: '139,820 كم',
    constellationOrOrbit: 'المدار الخامس · النظام الشمسي',
    composition: 'أحزمة أمونيا عاصفة ودوامات هيدروجين فائقة',
    imageUrl: '/src/assets/images/cosmos_jupiter_storms_1795311143000.jpg',
    summary:
      'أكبر كواكب المجموعة الشمسية، تتلاطم في غلافه الجوي أحزمة سحابية متعاكسة الاتجاه تحيط بأشهر إعصار كوكبي مستمر منذ قرون.',
    observatoryNotes:
      'تُبرز الصور المدارية القريبة تداخل التيارات النفاثة العنيفة التي تفوق سرعاتها 400 كيلومتر في الساعة.',
  },
  {
    id: 'creation-pillars',
    title: 'أعمدة السديم الكوني المضيئة',
    catalogCode: 'M16 · سديم النسر',
    category: 'nebulae',
    categoryLabel: 'السدم والعوالم',
    distance: '6,500 سنة ضوئية',
    diameter: '4 إلى 5 سنوات ضوئية',
    constellationOrOrbit: 'كوكبة الحية',
    composition: 'غاز الهيدروجين البارد والغبار النجمي المتأين',
    imageUrl: '/src/assets/images/cosmos_nebula_pillars_1795311143593.jpg',
    summary:
      'تشكيلات شاهقة من الغبار الكوني والغاز المتوهج تعمل كحاضنات طبيعية لولادة نجوم جديدة في أعماق الفضاء السحيق.',
    observatoryNotes:
      'نحتت الرياح النجمية الشديدة والأشعة فوق البنفسجية حواف هذه الأعمدة بتفاصيل ضوئية آسرة وسط حقل نجوم كثيف.',
  },
  {
    id: 'exoplanet-horizon',
    title: 'أفق الكوكب الخارجي المضيء',
    catalogCode: 'KEPLER-442b · عالم صخري',
    category: 'planets',
    categoryLabel: 'الكواكب',
    distance: '1,206 سنة ضوئية',
    diameter: '17,100 كم',
    constellationOrOrbit: 'المنطقة الصالحة للحياة · القيثارة',
    composition: 'غلاف جوي نيتروجيني وهالة كهرمانية مضيئة',
    imageUrl: '/src/assets/images/cosmos_exoplanet_horizon_1795311143275.jpg',
    featuredWide: true,
    summary:
      'منظر مداري فائق الدقة لكوكب صخري خارجي يطوقه هلال جوي رقيق عند شروق نجمه البعيد في ظلمة الفضاء السحيق.',
    observatoryNotes:
      'يكشف التوهج الطيفي الرقيق على حافة الأفق كثافة الغلاف الجوي وتفاعل الضوء النجمي مع طبقات السحب العليا.',
  },
  {
    id: 'sombrero-m104',
    title: 'مجرة القبعة المكسيكية (سومبريرو)',
    catalogCode: 'M104 · NGC 4594',
    category: 'galaxies',
    categoryLabel: 'المجرات',
    distance: '29.3 مليون سنة ضوئية',
    diameter: '50,000 سنة ضوئية',
    constellationOrOrbit: 'كوكبة العذراء',
    composition: 'نواة مجرية بالغة السطوع وحزام غباري متماثل',
    imageUrl: '/src/assets/images/cosmos_sombrero_galaxy_1795311143274.jpg',
    summary:
      'مجرة فريدة تُرصد من الحافة الجانبية، تجمع بين هالة نجمية واسعة وحلقة غبارية داكنة متناظرة بدقة هندسية مدهشة.',
    observatoryNotes:
      'تضم هالتها المحيطة ما يقارب 2,000 عنقود نجمي كروي وتُعد من أكثر المجرات استقطاباً للتأمل الفلكي.',
  },
];

export function CosmosGalleryScreen() {
  const [activeCategory, setActiveCategory] = useState<CosmosCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'editorial' | 'strip'>('editorial');
  const [favorites, setFavorites] = useState<Record<string, boolean>>({
    'ufo-sky-orbit': true,
    'andromeda-m31': true,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [autoTour, setAutoTour] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const filteredObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COSMIC_COLLECTION.filter((item) => {
      if (activeCategory === 'favorites' && !favorites[item.id]) return false;
      if (
        activeCategory !== 'all' &&
        activeCategory !== 'favorites' &&
        item.category !== activeCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.catalogCode.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.constellationOrOrbit.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery, favorites]);

  const selectedIndex = useMemo(
    () => (selectedId ? filteredObjects.findIndex((i) => i.id === selectedId) : -1),
    [filteredObjects, selectedId]
  );

  const selectedItem =
    selectedIndex >= 0
      ? filteredObjects[selectedIndex]
      : selectedId
      ? COSMIC_COLLECTION.find((i) => i.id === selectedId) || null
      : null;

  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFavorites((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const navigateLightbox = (dir: -1 | 1) => {
    const list = filteredObjects.length > 0 ? filteredObjects : COSMIC_COLLECTION;
    const currentIdx = selectedId ? list.findIndex((i) => i.id === selectedId) : 0;
    const nextIdx = (currentIdx + dir + list.length) % list.length;
    setSelectedId(list[nextIdx].id);
    setZoomed(false);
  };

  useEffect(() => {
    if (!selectedId) {
      setAutoTour(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedId(null);
        setZoomed(false);
      } else if (e.key === 'ArrowLeft') {
        navigateLightbox(1);
      } else if (e.key === 'ArrowRight') {
        navigateLightbox(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, filteredObjects]);

  useEffect(() => {
    if (!autoTour || !selectedId) return;
    const timer = window.setInterval(() => {
      navigateLightbox(1);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [autoTour, selectedId, filteredObjects]);

  const startGuidedTour = () => {
    const list = filteredObjects.length > 0 ? filteredObjects : COSMIC_COLLECTION;
    setSelectedId(list[0].id);
    setZoomed(false);
    setAutoTour(true);
  };

  const renderCosmicImage = (item: CosmicObject, className: string) => {
    if (brokenImages[item.id]) {
      return (
        <div
          className={`${className} flex flex-col items-center justify-center bg-[#061322] text-[#38BDF8]`}
        >
          <Telescope className="h-10 w-10 opacity-75" />
          <span className="mt-2 text-xs text-[#8DB2CF]">{item.title}</span>
        </div>
      );
    }
    return (
      <img
        src={item.imageUrl}
        alt={item.title}
        referrerPolicy="no-referrer"
        onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
        className={className}
      />
    );
  };

  const favCount = Object.values(favorites).filter(Boolean).length;

  return (
    <div className="space-y-10">
      {/* Editorial Observatory Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[#7DD3FC]/35 bg-[#0C2F54]/74 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(224,242,254,0.22),0_16px_40px_rgba(14,165,233,0.14)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#BAE6FD]">
                <UfoSaucerIcon className="h-4 w-6 text-[#7DD3FC]" />
                <span>المرصد السماوي والكوني</span>
                <span aria-hidden="true">·</span>
                <span>مجموعة منتقاة بدقة عالية</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold leading-tight text-[#F0F8FF] [text-wrap:balance]">
                أطلس المجرات والكواكب ومركبات UFO
              </h1>

              <p className="text-sm sm:text-base leading-relaxed text-[#D7ECFC] max-w-xl">
                واجهة تأملية احترافية تجمع صوراً عالية التباين للمجرات الحلزونية، الكواكب الحلقية، السدم النجمية، ومشاهد الصحون الطائرة فوق الكواكب السماوية مع معاينة مكبّرة.
              </p>
            </div>

            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-4 border-t border-sky-200/20 pt-5">
                <div>
                  <p className="text-[11px] text-[#A6CBE8]">الأجرام المرصودة</p>
                  <p className="mt-1 font-mono-num text-xl font-bold text-[#BAE6FD]">
                    {COSMIC_COLLECTION.length}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#A6CBE8]">أبعد مجرة</p>
                  <p className="mt-1 font-mono-num text-base sm:text-lg font-bold text-[#7DD3FC]">
                    29.3 مليون سنة ضوئية
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#A6CBE8]">المحفوظة بالمفضلة</p>
                  <p className="mt-1 font-mono-num text-xl font-bold text-[#F0F8FF]">{favCount}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={startGuidedTour}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] transition-colors cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  <span>بدء جولة العرض الكوني</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedId(COSMIC_COLLECTION[0].id)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-sky-200/25 bg-[#0E3A66]/75 px-5 py-2.5 text-sm font-medium text-[#F0F8FF] hover:bg-[#144B80]/85 transition-colors cursor-pointer"
                >
                  <Maximize2 className="h-4 w-4 text-[#7DD3FC]" />
                  <span>معاينة المدار السماوي</span>
                </button>
              </div>
            </div>
          </div>

          <div
            onClick={() => setSelectedId(COSMIC_COLLECTION[0].id)}
            className="lg:col-span-6 relative min-h-[300px] lg:min-h-[420px] group cursor-pointer overflow-hidden"
          >
            {renderCosmicImage(
              COSMIC_COLLECTION[0],
              'h-full w-full object-cover transition-transform duration-500 group-hover:scale-105'
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071E38]/90 via-black/15 to-transparent" />
            <div className="absolute bottom-5 right-5 left-5 flex items-end justify-between gap-4">
              <div>
                <p className="font-mono-num text-xs text-[#BAE6FD]">
                  {COSMIC_COLLECTION[0].catalogCode} · {COSMIC_COLLECTION[0].distance}
                </p>
                <p className="mt-1 text-lg font-bold text-[#F0F8FF]">
                  {COSMIC_COLLECTION[0].title}
                </p>
              </div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#7DD3FC]/50 bg-[#082240]/80 text-[#E0F2FE]">
                <Maximize2 className="h-4 w-4" />
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Observatory Controls Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-200/20 pb-5">
        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-1">
          {(
            [
              ['all', 'الكل'],
              ['galaxies', 'المجرات'],
              ['planets', 'الكواكب'],
              ['nebulae', 'السدم'],
              ['favorites', `المفضلة (${favCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveCategory(id)}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeCategory === id
                  ? 'bg-[#38BDF8] text-[#041220] font-bold'
                  : 'text-[#A6CBE8] hover:text-[#F0F8FF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search & Layout Mode */}
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CC4E4]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن مجرة أو كوكب أو UFO..."
              className="w-full rounded-lg border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md pr-9 pl-3 py-2 text-sm text-[#F0F8FF] placeholder:text-[#9CC4E4] focus:border-[#7DD3FC] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-1">
            <button
              type="button"
              onClick={() => setViewMode('editorial')}
              title="عرض الشبكة التحريرية"
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'editorial'
                  ? 'bg-[#38BDF8] text-[#041220]'
                  : 'text-[#A6CBE8] hover:text-[#F0F8FF]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('strip')}
              title="عرض الشريط الأفقي"
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'strip'
                  ? 'bg-[#38BDF8] text-[#041220]'
                  : 'text-[#A6CBE8] hover:text-[#F0F8FF]'
              }`}
            >
              <Rows3 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Gallery Grid or Panoramic Strip */}
      {filteredObjects.length === 0 ? (
        <div className="rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-10 text-center space-y-3">
          <p className="text-base font-bold text-[#F0F8FF]">لا توجد صور تطابق خيارات التصفية</p>
          <p className="text-sm text-[#A6CBE8]">جرّب مسح كلمة البحث أو العودة إلى عرض الكل.</p>
          <button
            type="button"
            onClick={() => {
              setActiveCategory('all');
              setSearchQuery('');
            }}
            className="mt-2 rounded-lg border border-[#7DD3FC]/45 px-4 py-2 text-xs font-bold text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer"
          >
            إظهار جميع المجرات والكواكب
          </button>
        </div>
      ) : viewMode === 'editorial' ? (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredObjects.map((item, idx) => {
            const isWideLead = item.featuredWide && activeCategory === 'all' && idx === 0;
            const isFav = Boolean(favorites[item.id]);
            return (
              <article
                key={item.id}
                onClick={() => {
                  setSelectedId(item.id);
                  setZoomed(false);
                }}
                className={`group flex flex-col justify-between overflow-hidden rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] hover:border-[#7DD3FC]/65 transition-colors cursor-pointer ${
                  isWideLead ? 'lg:col-span-2' : ''
                }`}
              >
                <div className={`relative overflow-hidden bg-[#082240] ${isWideLead ? 'aspect-[16/9]' : 'aspect-[4/3]'}`}>
                  {renderCosmicImage(
                    item,
                    'h-full w-full object-cover transition-transform duration-500 group-hover:scale-105'
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B2D52] via-black/10 to-transparent" />

                  <button
                    type="button"
                    onClick={(e) => toggleFavorite(item.id, e)}
                    aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                    className={`absolute top-4 left-4 flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                      isFav
                        ? 'border-[#7DD3FC] bg-[#38BDF8]/25 text-[#E0F2FE]'
                        : 'border-sky-200/25 bg-[#082240]/75 text-[#D7ECFC] hover:text-[#E0F2FE]'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <div className="p-5 sm:p-6 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#7DD3FC]">
                      <span>{item.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-[#A6CBE8]">{item.catalogCode}</span>
                    </div>
                    <h2 className="text-xl font-bold text-[#F0F8FF] group-hover:text-[#BAE6FD] transition-colors">
                      {item.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#D7ECFC]">{item.summary}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-sky-200/20 pt-3 text-xs text-[#A6CBE8]">
                    <span className="font-mono-num">{item.distance}</span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#7DD3FC]">
                      <span>معاينة مكبّرة</span>
                      <Maximize2 className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        /* Panoramic Horizontal Strip View */
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-[#A6CBE8]">
            <Sparkles className="h-4 w-4 text-[#7DD3FC]" />
            <span>اسحب أفقياً لاستعراض البانوراما الكونية أو اضغط على أي صورة للتكبير</span>
          </div>
          <div className="flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory">
            {filteredObjects.map((item) => {
              const isFav = Boolean(favorites[item.id]);
              return (
                <article
                  key={item.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    setZoomed(false);
                  }}
                  className="snap-start shrink-0 w-[300px] sm:w-[380px] group overflow-hidden rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md hover:border-[#7DD3FC]/65 transition-colors cursor-pointer"
                >
                  <div className="relative h-56 overflow-hidden bg-[#082240]">
                    {renderCosmicImage(
                      item,
                      'h-full w-full object-cover transition-transform duration-500 group-hover:scale-105'
                    )}
                    <button
                      type="button"
                      onClick={(e) => toggleFavorite(item.id, e)}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                      className={`absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer ${
                        isFav
                          ? 'border-[#7DD3FC] bg-[#38BDF8]/25 text-[#E0F2FE]'
                          : 'border-sky-200/25 bg-[#082240]/75 text-[#D7ECFC]'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <div className="p-5 space-y-2">
                    <p className="text-xs text-[#7DD3FC]">
                      {item.categoryLabel} · <span className="font-mono-num">{item.catalogCode}</span>
                    </p>
                    <h3 className="text-lg font-bold text-[#F0F8FF]">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-[#D7ECFC] line-clamp-2">
                      {item.summary}
                    </p>
                    <p className="pt-2 font-mono-num text-xs text-[#9CC4E4]">{item.distance}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Fullscreen Astronomical Lightbox Modal */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedItem.title}
          onClick={() => {
            setSelectedId(null);
            setZoomed(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041428]/80 p-3 sm:p-6 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#7DD3FC]/40 bg-[#0C2F54]/92 backdrop-blur-xl grid grid-cols-1 lg:grid-cols-12 shadow-2xl"
          >
            {/* Lightbox Viewer */}
            <div className="lg:col-span-8 relative bg-[#040E1A] flex items-center justify-center min-h-[300px] sm:min-h-[480px] overflow-hidden">
              <div
                className={`w-full h-full flex items-center justify-center transition-transform duration-500 ${
                  zoomed ? 'scale-125 cursor-zoom-out' : 'scale-100 cursor-zoom-in'
                }`}
                onClick={() => setZoomed((z) => !z)}
              >
                {renderCosmicImage(selectedItem, 'max-h-[75vh] w-full object-contain')}
              </div>

              <div className="absolute top-4 left-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240]/85 text-[#F0F8FF] hover:border-[#38BDF8] cursor-pointer"
                  aria-label="تكبير أو تصغير"
                >
                  {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setAutoTour((t) => !t)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                    autoTour
                      ? 'border-[#38BDF8] bg-[#38BDF8] text-[#041220] font-bold'
                      : 'border-sky-300/20 bg-[#082240]/85 text-[#F0F8FF]'
                  }`}
                >
                  {autoTour ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{autoTour ? 'إيقاف العرض التلقائي' : 'عرض تلقائي'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigateLightbox(-1)}
                aria-label="السابق"
                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-sky-300/20 bg-[#082240]/85 text-[#F0F8FF] hover:border-[#38BDF8] cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigateLightbox(1)}
                aria-label="التالي"
                className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-sky-300/20 bg-[#082240]/85 text-[#F0F8FF] hover:border-[#38BDF8] cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            </div>

            {/* Telemetry & Narrative Side Panel */}
            <div className="lg:col-span-4 p-6 sm:p-7 flex flex-col justify-between space-y-6 border-t lg:border-t-0 lg:border-r border-sky-300/15">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono-num text-xs text-[#7DD3FC]">
                      {selectedItem.categoryLabel} · {selectedItem.catalogCode}
                    </p>
                    <h2 className="mt-1 text-2xl font-bold text-[#F0F8FF]">{selectedItem.title}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setZoomed(false);
                    }}
                    aria-label="إغلاق"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-300/20 text-[#8DB2CF] hover:text-[#F0F8FF] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-[#C8E1F5]">{selectedItem.summary}</p>
                <p className="text-xs leading-relaxed text-[#8DB2CF] border-t border-sky-300/15 pt-4">
                  {selectedItem.observatoryNotes}
                </p>

                <dl className="divide-y divide-sky-300/15 border-t border-sky-300/15 text-xs">
                  <div className="flex justify-between gap-3 py-2.5">
                    <dt className="text-[#8DB2CF]">المسافة</dt>
                    <dd className="font-mono-num font-bold text-[#BAE6FD]">
                      {selectedItem.distance}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2.5">
                    <dt className="text-[#8DB2CF]">القطر التقريبي</dt>
                    <dd className="font-mono-num text-[#F0F8FF]">{selectedItem.diameter}</dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2.5">
                    <dt className="text-[#8DB2CF]">الموقع / المدار</dt>
                    <dd className="text-[#C8E1F5] text-left">{selectedItem.constellationOrOrbit}</dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2.5">
                    <dt className="text-[#8DB2CF]">البنية</dt>
                    <dd className="text-[#C8E1F5] text-left">{selectedItem.composition}</dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center gap-3 border-t border-sky-300/15 pt-4">
                <button
                  type="button"
                  onClick={(e) => toggleFavorite(selectedItem.id, e)}
                  className={`min-h-[42px] flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    favorites[selectedItem.id]
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#BAE6FD]'
                      : 'border-sky-300/20 text-[#C8E1F5] hover:border-[#38BDF8]/50'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${favorites[selectedItem.id] ? 'fill-current' : ''}`} />
                  <span>{favorites[selectedItem.id] ? 'محفوظ في المفضلة' : 'حفظ في المفضلة'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
