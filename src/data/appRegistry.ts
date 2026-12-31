import type { AppId, CustomModuleApp, SiteConfig } from '../types/os';
import type { MessengerPlatform } from '../types/profile';

export interface AppModuleManifest {
  id: AppId;
  name: string;
  category: 'tools' | 'games' | 'content' | 'system';
  version: string;
  description: string;
  keywords: string;
  platforms: MessengerPlatform[];
  locked?: boolean;
  defaultBadge?: string;
}

export const CORE_APP_REGISTRY: AppModuleManifest[] = [
  { id: 'aichat', name: 'چت هوشمند', category: 'tools', version: '2.1.0', description: 'دستیار هوشمند با رابط گفت‌وگوی تمیز', keywords: 'ai chatbot هوش مصنوعی چت بات دستیار', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'dating', name: 'دوستیابی', category: 'content', version: '2.4.0', description: 'آشنایی و گفت‌وگوی هوشمند بر اساس شهر و علایق', keywords: 'dating chat دوستیابی همصحبت چت آشنایی', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'spy', name: 'جاسوس آنلاین', category: 'games', version: '3.0.0', description: 'بازی چندنفره جاسوس با مچ‌میکینگ تصادفی و ویس زنده', keywords: 'spy جاسوس ویس چت آنلاین مافیا', platforms: ['eitaa', 'telegram', 'bale'], defaultBadge: 'آنلاین' },
  { id: 'quiz', name: 'کوییز چالش', category: 'games', version: '2.2.0', description: 'مسابقه اطلاعات عمومی و چالش آنلاین', keywords: 'quiz کوییز چالش اطلاعات عمومی مسابقه', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'negareno', name: 'نگارنو گیمز', category: 'games', version: '1.8.0', description: 'مجموعه بازی‌های فکری و سرگرمی فارسی', keywords: 'negareno وردل پانتومیم اسم فامیل سودوکو مین روب فال حافظ', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'games', name: 'بازی‌ها', category: 'games', version: '2.5.0', description: 'گیم‌هاب یکپارچه بازی‌های آنلاین و کلاسیک', keywords: 'games بازی آرکید سرگرمی', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'music', name: 'موزیک', category: 'content', version: '2.0.0', description: 'پخش‌کننده موسیقی با هماهنگی داینامیک آیلند', keywords: 'music موزیک آهنگ آهنگیفای صدا لوفای', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'anime', name: 'انیمه', category: 'content', version: '1.9.0', description: 'دنیای انیمه و معرفی قسمت‌های منتخب', keywords: 'anime انیمه فیلم سریال کارتون', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'weather', name: 'آب و هوا', category: 'tools', version: '1.5.0', description: 'پیش‌بینی لحظه‌ای آب‌وهوای شهرها', keywords: 'weather هوا باران تهران دما', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'markets', name: 'بازار ارز', category: 'tools', version: '1.7.0', description: 'نرخ لحظه‌ای دلار، طلا، سکه و رمزارزها', keywords: 'markets دلار طلا سکه ارز رمزارز بیتکوین', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'xo', name: 'دوز آنلاین', category: 'games', version: '1.6.0', description: 'دوئل دوز با ربات یا حریف آنلاین', keywords: 'xo دوز دوئل تیک‌تک‌تو آنلاین', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'hextris', name: 'هگستریس', category: 'games', version: '1.2.0', description: 'پازل شش‌ضلعی سرعتی', keywords: 'hextris شش ضلعی پازل github web games', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'tetris', name: 'تتریس پرو', category: 'games', version: '1.3.0', description: 'تتریس کلاسیک با کنترل لمسی', keywords: 'tetris تتریس آجر پازل github', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'tower', name: 'برج تعادل', category: 'games', version: '1.1.0', description: 'ساخت بلندترین برج با دقت بالا', keywords: 'tower stack برج تعادل سه بعدی', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'breakout', name: 'آجرشکن', category: 'games', version: '1.1.0', description: 'آجرشکن آرکید روان', keywords: 'breakout آجرشکن توپ', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'puzzle2048', name: '۲۰۴۸', category: 'games', version: '1.1.0', description: 'پازل اعداد ۲۰۴۸', keywords: '2048 پازل فکری', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'clock', name: 'ساعت و تایمر', category: 'tools', version: '1.4.0', description: 'ساعت، تایمر معکوس و کرنومتر', keywords: 'clock timer stopwatch ساعت تایمر کرنومتر', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'calculator', name: 'ماشین‌حساب', category: 'tools', version: '1.2.0', description: 'ماشین‌حساب استاندارد با طراحی iOS', keywords: 'calc ماشین حساب عدد', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'notes', name: 'یادداشت‌ها', category: 'tools', version: '1.4.0', description: 'دفترچه یادداشت سریع محلی', keywords: 'notes یادداشت متن', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'camera', name: 'دوربین', category: 'tools', version: '2.0.0', description: 'دوربین هوشمند با فیلترهای زنده و تصحیح رنگ', keywords: 'camera دوربین عکس سلفی فیلتر کارتون حیوانات ویدیو رنگ', platforms: ['eitaa', 'telegram', 'bale'] },
  { id: 'settings', name: 'تنظیمات', category: 'system', version: '3.0.0', description: 'پروفایل واحد، پوسته، رمز ورود و مدیریت برنامه‌ها', keywords: 'settings تنظیمات پوسته والپیپر شیشه‌ای مدیریت برنامه رمز پروفایل', platforms: ['eitaa', 'telegram', 'bale'], locked: true },
];

export function resolveAppManifest(id: AppId, config: SiteConfig): AppModuleManifest | undefined {
  const base = CORE_APP_REGISTRY.find((m) => m.id === id);
  if (!base) return undefined;
  const ov = config.appModuleOverrides?.[id];
  const label = config.appLabelOverrides?.[id];
  return {
    ...base,
    name: label || base.name,
    version: ov?.version || base.version,
    description: ov?.description || base.description,
    defaultBadge: ov?.badge ?? base.defaultBadge,
  };
}

export function getActiveCustomApps(config: SiteConfig): CustomModuleApp[] {
  return (config.customApps || []).filter((a) => a.enabled && a.url.startsWith('https://'));
}
