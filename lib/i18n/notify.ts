// Lightweight, vue-i18n-free message lookup for the background service worker
// (which has no Vue runtime). Inlines ONLY the one string it needs per language —
// importing the full JSON catalogs here would bundle ~60 KB into background.js for
// a single key. Keep in sync with each locale's `notification.stale`.
const STALE: Record<string, string> & { en: string } = {
  en: '{count} tabs untouched for {days}+ days',
  es: '{count} pestañas sin tocar durante más de {days} días',
  de: '{count} Tabs seit über {days} Tagen unberührt',
  fr: '{count} onglets inactifs depuis plus de {days} jours',
  it: '{count} schede non toccate da {days}+ giorni',
  ro: 'File neatinse: {count} (peste {days} z)',
  'pt-PT': '{count} separadores sem uso há {days}+ dias',
  ru: '{count} вкладок не открывались {days}+ дней',
  tr: '{count} sekme {days}+ gündür kullanılmadı',
  ja: '{count} 個のタブが {days} 日以上未使用です',
  ko: '{count}개 탭이 {days}일 이상 사용되지 않음',
  'zh-CN': '{count} 个标签页已 {days} 天以上未使用',
};
// Keep in sync with each locale's `common.storageFull`.
const STORAGE_FULL: Record<string, string> & { en: string } = {
  en: 'Storage is full. New activity is not being saved. Open TabStyr to export a backup, then clear old data.',
  es: 'Almacenamiento lleno: la actividad nueva no se guarda. Abre TabStyr para exportar una copia y borrar datos antiguos.',
  de: 'Speicher voll: neue Aktivität wird nicht gespeichert. Öffne TabStyr, um ein Backup zu exportieren und alte Daten zu löschen.',
  fr: "Stockage plein : la nouvelle activité n'est pas enregistrée. Ouvre TabStyr pour exporter une sauvegarde, puis effacer les anciennes données.",
  it: 'Spazio pieno: la nuova attività non viene salvata. Apri TabStyr per esportare un backup ed eliminare i vecchi dati.',
  ro: 'Spațiu plin: activitatea nouă nu se salvează. Deschide TabStyr pentru a exporta o copie de rezervă și a șterge datele vechi.',
  'pt-PT': 'Armazenamento cheio: a nova atividade não está a ser guardada. Abre o TabStyr para exportar uma cópia de segurança e apagar dados antigos.',
  ru: 'Хранилище заполнено: новая активность не сохраняется. Откройте TabStyr, чтобы экспортировать копию и удалить старые данные.',
  tr: 'Depolama dolu: yeni etkinlik kaydedilmiyor. Yedek dışa aktarmak ve eski verileri silmek için TabStyr’ı açın.',
  ja: 'ストレージが満杯です。新しい計測は保存されていません。TabStyr を開いてバックアップを書き出し、古いデータを削除してください。',
  ko: '저장 공간이 가득 찼습니다. 새 활동이 저장되지 않습니다. TabStyr를 열어 백업을 내보내고 오래된 데이터를 삭제하세요.',
  'zh-CN': '存储已满，新的活动未被保存。打开 TabStyr 导出备份并清除旧数据。',
};
// Keep in sync with each locale's `notification.budget`. {category} is the
// localized category name (from CATEGORY_LABELS below).
const BUDGET: Record<string, string> & { en: string } = {
  en: 'Daily budget reached: {category}',
  es: 'Presupuesto diario alcanzado: {category}',
  de: 'Tagesbudget erreicht: {category}',
  fr: 'Budget quotidien atteint : {category}',
  it: 'Budget giornaliero raggiunto: {category}',
  ro: 'Bugetul zilnic a fost atins: {category}',
  'pt-PT': 'Limite diário atingido: {category}',
  ru: 'Дневной лимит достигнут: {category}',
  tr: 'Günlük bütçe doldu: {category}',
  ja: '本日の上限に到達: {category}',
  ko: '오늘 예산 도달: {category}',
  'zh-CN': '已达每日预算：{category}',
};

const PAGE_TOAST_CLOSE: Record<string, string> & { en: string } = {
  en: 'Close',
  es: 'Cerrar',
  de: 'Schließen',
  fr: 'Fermer',
  it: 'Chiudi',
  ro: 'Închide',
  'pt-PT': 'Fechar',
  ru: 'Закрыть',
  tr: 'Kapat',
  ja: '閉じる',
  ko: '닫기',
  'zh-CN': '关闭',
};

const OPEN_DASHBOARD: Record<string, string> & { en: string } = {
  en: 'Open dashboard',
  es: 'Abrir panel',
  de: 'Dashboard öffnen',
  fr: 'Ouvrir le tableau de bord',
  it: 'Apri dashboard',
  ro: 'Deschide tabloul de bord',
  'pt-PT': 'Abrir painel',
  ru: 'Открыть панель',
  tr: 'Panoyu aç',
  ja: 'ダッシュボードを開く',
  ko: '대시보드 열기',
  'zh-CN': '打开仪表板',
};

// Keep in sync with each locale's `notification.sessionAlert`. {domain} is the
// raw hostname (not localized — a hostname reads the same in every language).
const SESSION_ALERT: Record<string, string> & { en: string } = {
  en: "You've been on {domain} for {minutes}+ min",
  es: 'Llevas {minutes}+ min en {domain}',
  de: 'Du bist seit {minutes}+ Min. auf {domain}',
  fr: 'Vous êtes sur {domain} depuis {minutes}+ min',
  it: 'Sei su {domain} da {minutes}+ min',
  ro: 'Ești pe {domain} de {minutes}+ min',
  'pt-PT': 'Estás em {domain} há {minutes}+ min',
  ru: 'Вы на {domain} уже {minutes}+ мин',
  tr: '{domain} üzerinde {minutes}+ dk’dır bulunuyorsunuz',
  ja: '{domain} を {minutes} 分以上見ています',
  ko: '{domain}에서 {minutes}분 이상 머물렀습니다',
  'zh-CN': '你已在 {domain} 停留 {minutes}+ 分钟',
};

// Localized category names for the SW (which has no vue-i18n). Small, single-word
// strings — same rationale as STALE/STORAGE_FULL: inline rather than bundle the
// full catalogs. Keep in sync with each locale's `categories.*`.
const CATEGORY_LABELS: Record<string, Record<string, string>> & { en: Record<string, string> } = {
  en: { Work: 'Work', Dev: 'Dev', AI: 'AI', Finance: 'Finance', Social: 'Social', Media: 'Media', News: 'News', Shopping: 'Shopping', Other: 'Other' },
  es: { Work: 'Trabajo', Dev: 'Desarrollo', AI: 'IA', Finance: 'Finanzas', Social: 'Social', Media: 'Multimedia', News: 'Noticias', Shopping: 'Compras', Other: 'Otros' },
  de: { Work: 'Arbeit', Dev: 'Entwicklung', AI: 'KI', Finance: 'Finanzen', Social: 'Soziales', Media: 'Medien', News: 'Nachrichten', Shopping: 'Einkaufen', Other: 'Sonstiges' },
  fr: { Work: 'Travail', Dev: 'Développement', AI: 'IA', Finance: 'Finance', Social: 'Réseaux sociaux', Media: 'Médias', News: 'Actualités', Shopping: 'Achats', Other: 'Autre' },
  it: { Work: 'Lavoro', Dev: 'Sviluppo', AI: 'IA', Finance: 'Finanza', Social: 'Social', Media: 'Media', News: 'Notizie', Shopping: 'Acquisti', Other: 'Altro' },
  ro: { Work: 'Muncă', Dev: 'Dezvoltare', AI: 'IA', Finance: 'Finanțe', Social: 'Social', Media: 'Media', News: 'Știri', Shopping: 'Cumpărături', Other: 'Altele' },
  'pt-PT': { Work: 'Trabalho', Dev: 'Desenvolvimento', AI: 'IA', Finance: 'Finanças', Social: 'Social', Media: 'Multimédia', News: 'Notícias', Shopping: 'Compras', Other: 'Outros' },
  ru: { Work: 'Работа', Dev: 'Разработка', AI: 'ИИ', Finance: 'Финансы', Social: 'Соцсети', Media: 'Медиа', News: 'Новости', Shopping: 'Покупки', Other: 'Прочее' },
  tr: { Work: 'İş', Dev: 'Geliştirme', AI: 'Yapay zekâ', Finance: 'Finans', Social: 'Sosyal', Media: 'Medya', News: 'Haberler', Shopping: 'Alışveriş', Other: 'Diğer' },
  ja: { Work: '仕事', Dev: '開発', AI: 'AI', Finance: '金融', Social: 'ソーシャル', Media: 'メディア', News: 'ニュース', Shopping: 'ショッピング', Other: 'その他' },
  ko: { Work: '업무', Dev: '개발', AI: 'AI', Finance: '금융', Social: '소셜', Media: '미디어', News: '뉴스', Shopping: '쇼핑', Other: '기타' },
  'zh-CN': { Work: '工作', Dev: '开发', AI: 'AI', Finance: '财务', Social: '社交', Media: '媒体', News: '新闻', Shopping: '购物', Other: '其他' },
};

const CODES = Object.keys(STALE);

function resolve(pref: string | undefined): string {
  if (pref === 'pt-BR') pref = 'pt-PT';
  if (pref && pref !== 'auto' && CODES.includes(pref)) return pref;
  const ui = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  if (CODES.includes(ui)) return ui;
  const hit = CODES.find((c) => c.split('-')[0] === ui.split('-')[0]);
  return hit ?? 'en';
}

function interpolate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? `{${k}}`));
}

/** Localized stale-tab notification message for a stored language preference. */
export function staleNotification(languagePref: string | undefined, count: number, days: number): string {
  return interpolate(STALE[resolve(languagePref)] ?? STALE.en, { count, days });
}

/** Localized "storage full" notification message for a stored language preference. */
export function storageFullNotification(languagePref: string | undefined): string {
  return STORAGE_FULL[resolve(languagePref)] ?? STORAGE_FULL.en;
}

/**
 * Localized budget-reached notification. `category` is the canonical English
 * category key; it's localized via CATEGORY_LABELS before interpolation.
 */
export function budgetNotification(languagePref: string | undefined, category: string): string {
  const lang = resolve(languagePref);
  const label = CATEGORY_LABELS[lang]?.[category] ?? CATEGORY_LABELS.en[category] ?? category;
  return interpolate(BUDGET[lang] ?? BUDGET.en, { category: label });
}

/** Localized button labels for the in-page budget toast. */
export function pageToastLabels(languagePref: string | undefined): { openLabel: string; closeLabel: string } {
  const lang = resolve(languagePref);
  return { openLabel: OPEN_DASHBOARD[lang] ?? OPEN_DASHBOARD.en, closeLabel: PAGE_TOAST_CLOSE[lang] ?? PAGE_TOAST_CLOSE.en };
}

/** Localized continuous-session nudge, e.g. "You've been on reddit.com for 30+ min". */
export function sessionAlertNotification(languagePref: string | undefined, domain: string, minutes: number): string {
  return interpolate(SESSION_ALERT[resolve(languagePref)] ?? SESSION_ALERT.en, { domain, minutes });
}
