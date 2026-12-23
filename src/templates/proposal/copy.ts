import type { ProjectType } from "@/lib/pricing/types";
import type { DocLocale } from "@/lib/locale";

/**
 * Все тексты КП на трёх языках. Названия функций и доп. услуг берём из
 * messages/<locale>.json — те же слова клиент видел в калькуляторе.
 */
export interface ProposalCopy {
  title: string;
  number: string;
  date: string;
  validUntil: string;
  client: string;
  price: string;
  term: string;
  sum: string;
  weeks: (n: number) => string;
  task: string;
  included: string;
  colItem: string;
  colPrice: string;
  total: string;
  urgent: string;
  custom: (note: string) => string;
  customPrice: string;
  excluded: string;
  excludedNote: string;
  exContent: string;
  exAdmin: string;
  exLanguages: string;
  exAds: string;
  exAdsAndSeo: string;
  exPaymentFees: string;
  exStores: string;
  exAiUsage: string;
  stages: string;
  colStage: string;
  colWeeks: string;
  stageNames: [string, string, string, string];
  stageNamesDesign: [string, string, string, string];
  payment: string;
  prepay: string;
  postpay: string;
  payNote: (rate: string) => string;
  firstYear: (yearly: string) => string;
  editsFrom: (price: string) => string;
  market: (usd: string, pct: number) => string;
  needs: string;
  needDomain: string;
  needBrand: string;
  needContent: string;
  needPerson: string;
  needCatalog: string;
  needMerchant: string;
  needIntegration: string;
  needDocs: string;
  next: string;
  nextText: string;
  online: string;
  base: Record<ProjectType, { title: string; text: string }>;
}

/** «1 неделя», «2 недели», «5 недель». */
export function weeksRu(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} неделя`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} недели`;
  return `${n} недель`;
}

const ru: ProposalCopy = {
  title: "Коммерческое предложение",
  number: "№",
  date: "Дата",
  validUntil: "Действует до",
  client: "Для",
  price: "Цена",
  term: "Срок",
  sum: "сум",
  weeks: weeksRu,
  task: "Задача",
  included: "Что входит в цену",
  colItem: "Работы",
  colPrice: "Цена",
  total: "Итого",
  urgent: "Срочный запуск (+35 %)",
  custom: (note) => `Другое: ${note}`,
  customPrice: "оценим отдельно",
  excluded: "Что не входит",
  excludedNote: "Всё, чего нет в таблице выше, сначала оцениваем и согласуем с вами.",
  exContent: "Тексты, переводы и фотосъёмка",
  exAdmin: "Админ-панель, чтобы менять содержание самостоятельно",
  exLanguages: "Версии на других языках",
  exAds: "Реклама и её бюджет",
  exAdsAndSeo: "SEO-продвижение и реклама",
  exPaymentFees: "Комиссии платёжных систем",
  exStores: "Аккаунты разработчика App Store и Google Play",
  exAiUsage: "Оплата AI-моделей по тарифу провайдера",
  stages: "Этапы и сроки",
  colStage: "Этап",
  colWeeks: "Неделя",
  stageNames: ["Структура и дизайн", "Разработка", "Наполнение и интеграции", "Тестирование и запуск"],
  stageNamesDesign: ["Сценарии и структура", "Прототип", "Дизайн экранов", "Правки и передача файлов Figma"],
  payment: "Оплата",
  prepay: "Предоплата до начала работ",
  postpay: "После запуска и подписания акта",
  payNote: (rate) => `Оплата в сумах по курсу на день платежа. В расчёте курс ${rate} сум за $1.`,
  firstYear: (yearly) => `Хостинг, домен и SSL на первый год включены, со второго года ${yearly} в год.`,
  editsFrom: (price) => `Правки после запуска от ${price}.`,
  market: (usd, pct) => `Команда из 6 человек по ставкам Ташкента обошлась бы примерно в ${usd}. Наша цена ниже на ${pct} %.`,
  needs: "Что нужно от вас",
  needDomain: "Доступ к домену или выбор нового",
  needBrand: "Логотип и фирменные материалы, если есть",
  needContent: "Тексты и фото",
  needPerson: "Один человек, который согласует решения",
  needCatalog: "Список товаров с ценами",
  needMerchant: "Договор с платёжной системой",
  needIntegration: "Доступы к системам, которые подключаем",
  needDocs: "Документы для базы знаний",
  next: "Следующий шаг",
  nextText: "Напишите нам в Telegram или позвоните. Уточним детали, закрепим состав и цену в договоре и начнём после предоплаты.",
  online: "Эта смета онлайн",
  base: {
    website: { title: "Сайт: основа", text: "Структура, дизайн, вёрстка под телефон и компьютер, форма заявки, запуск" },
    webApp: { title: "Веб-приложение: основа", text: "Проектирование, интерфейс, серверная часть, база данных, запуск" },
    mobileApp: { title: "Мобильное приложение: основа", text: "Проектирование, интерфейс, серверная часть, тестирование" },
    ai: { title: "AI-решение: основа", text: "Сценарии, подключение модели, проверка ответов, запуск" },
    automation: { title: "Автоматизация: основа", text: "Разбор процесса, настройка связок, проверка, запуск" },
    uiux: { title: "UI/UX-дизайн: основа", text: "Сценарии, структура, дизайн экранов, файлы Figma" },
    other: { title: "Проект: основа", text: "Разбор задачи и базовый объём работ" },
  },
};

const en: ProposalCopy = {
  title: "Commercial proposal",
  number: "No.",
  date: "Date",
  validUntil: "Valid until",
  client: "For",
  price: "Price",
  term: "Timeline",
  sum: "UZS",
  weeks: (n) => `${n} ${n === 1 ? "week" : "weeks"}`,
  task: "The task",
  included: "What the price includes",
  colItem: "Work",
  colPrice: "Price",
  total: "Total",
  urgent: "Rush delivery (+35%)",
  custom: (note) => `Other: ${note}`,
  customPrice: "quoted separately",
  excluded: "What is not included",
  excludedNote: "Anything missing from the table above is quoted and agreed with you first.",
  exContent: "Copywriting, translation and photography",
  exAdmin: "An admin panel for editing content yourself",
  exLanguages: "Versions in other languages",
  exAds: "Advertising and its budget",
  exAdsAndSeo: "SEO promotion and advertising",
  exPaymentFees: "Payment system fees",
  exStores: "App Store and Google Play developer accounts",
  exAiUsage: "AI model usage at the provider's rates",
  stages: "Stages and timeline",
  colStage: "Stage",
  colWeeks: "Week",
  stageNames: ["Structure and design", "Development", "Content and integrations", "Testing and launch"],
  stageNamesDesign: ["User flows and structure", "Prototype", "Screen design", "Revisions and Figma handover"],
  payment: "Payment",
  prepay: "Prepayment before work starts",
  postpay: "After launch and signed acceptance",
  payNote: (rate) => `Payments in UZS use the exchange rate on the payment day. This estimate uses ${rate} UZS per $1.`,
  firstYear: (yearly) => `Hosting, domain and SSL are included for the first year, then ${yearly} per year.`,
  editsFrom: (price) => `Changes after launch from ${price}.`,
  market: (usd, pct) => `A team of 6 at Tashkent salaries would cost about ${usd}. Our price is ${pct}% lower.`,
  needs: "What we need from you",
  needDomain: "Access to your domain, or a choice of a new one",
  needBrand: "Logo and brand materials, if you have them",
  needContent: "Texts and photos",
  needPerson: "One person who approves decisions",
  needCatalog: "Product list with prices",
  needMerchant: "A contract with the payment system",
  needIntegration: "Access to the systems we connect",
  needDocs: "Documents for the knowledge base",
  next: "Next step",
  nextText: "Message us on Telegram or call. We will clarify the details, fix the scope and price in a contract, and start after the prepayment.",
  online: "This estimate online",
  base: {
    website: { title: "Website: core", text: "Structure, design, mobile and desktop layout, contact form, launch" },
    webApp: { title: "Web app: core", text: "Planning, interface, backend, database, launch" },
    mobileApp: { title: "Mobile app: core", text: "Planning, interface, backend, testing" },
    ai: { title: "AI solution: core", text: "Scenarios, model integration, answer checks, launch" },
    automation: { title: "Automation: core", text: "Process review, integration setup, checks, launch" },
    uiux: { title: "UI/UX design: core", text: "User flows, structure, screen design, Figma files" },
    other: { title: "Project: core", text: "Task review and a basic scope of work" },
  },
};

const uz: ProposalCopy = {
  title: "Tijorat taklifi",
  number: "№",
  date: "Sana",
  validUntil: "Amal qilish muddati",
  client: "Kimga",
  price: "Narx",
  term: "Muddat",
  sum: "soʻm",
  weeks: (n) => `${n} hafta`,
  task: "Vazifa",
  included: "Narxga nimalar kiradi",
  colItem: "Ishlar",
  colPrice: "Narx",
  total: "Jami",
  urgent: "Shoshilinch ishga tushirish (+35 %)",
  custom: (note) => `Boshqa: ${note}`,
  customPrice: "alohida baholanadi",
  excluded: "Narxga nimalar kirmaydi",
  excludedNote: "Yuqoridagi jadvalda yoʻq ishlarni avval baholaymiz va siz bilan kelishamiz.",
  exContent: "Matnlar, tarjima va suratga olish",
  exAdmin: "Kontentni mustaqil oʻzgartirish uchun admin-panel",
  exLanguages: "Boshqa tillardagi versiyalar",
  exAds: "Reklama va uning byudjeti",
  exAdsAndSeo: "SEO va reklama",
  exPaymentFees: "Toʻlov tizimlari komissiyasi",
  exStores: "App Store va Google Play dasturchi akkauntlari",
  exAiUsage: "AI modellari uchun provayder tarifi boʻyicha toʻlov",
  stages: "Bosqichlar va muddatlar",
  colStage: "Bosqich",
  colWeeks: "Hafta",
  stageNames: ["Tuzilma va dizayn", "Ishlab chiqish", "Kontent va integratsiyalar", "Sinov va ishga tushirish"],
  stageNamesDesign: ["Ssenariylar va tuzilma", "Prototip", "Ekranlar dizayni", "Tuzatishlar va Figma fayllarini topshirish"],
  payment: "Toʻlov",
  prepay: "Ish boshlanishidan oldin",
  postpay: "Ishga tushirilgach va dalolatnoma imzolangach",
  payNote: (rate) => `Toʻlov soʻmda, toʻlov kunidagi kurs boʻyicha. Hisobda 1 $ = ${rate} soʻm.`,
  firstYear: (yearly) => `Birinchi yil uchun xosting, domen va SSL narxga kiradi, ikkinchi yildan yiliga ${yearly}.`,
  editsFrom: (price) => `Ishga tushirilgandan keyingi oʻzgartirishlar ${price} dan.`,
  market: (usd, pct) => `Toshkent stavkalari boʻyicha 6 kishilik jamoa taxminan ${usd} turadi. Bizning narx ${pct} % past.`,
  needs: "Sizdan nimalar kerak",
  needDomain: "Domenga kirish yoki yangi domen tanlash",
  needBrand: "Logotip va brend materiallari, agar boʻlsa",
  needContent: "Matnlar va suratlar",
  needPerson: "Qarorlarni tasdiqlaydigan bir kishi",
  needCatalog: "Narxlari bilan mahsulotlar roʻyxati",
  needMerchant: "Toʻlov tizimi bilan shartnoma",
  needIntegration: "Ulanadigan tizimlarga kirish huquqi",
  needDocs: "Bilimlar bazasi uchun hujjatlar",
  next: "Keyingi qadam",
  nextText: "Telegramda yozing yoki qoʻngʻiroq qiling. Tafsilotlarni aniqlashtiramiz, ish hajmi va narxni shartnomada belgilaymiz va oldindan toʻlovdan soʻng boshlaymiz.",
  online: "Smeta onlayn",
  base: {
    website: { title: "Sayt: asosiy qism", text: "Tuzilma, dizayn, telefon va kompyuterga moslash, ariza shakli, ishga tushirish" },
    webApp: { title: "Veb-ilova: asosiy qism", text: "Loyihalash, interfeys, server qismi, maʼlumotlar bazasi, ishga tushirish" },
    mobileApp: { title: "Mobil ilova: asosiy qism", text: "Loyihalash, interfeys, server qismi, sinov" },
    ai: { title: "AI yechim: asosiy qism", text: "Ssenariylar, modelni ulash, javoblarni tekshirish, ishga tushirish" },
    automation: { title: "Avtomatlashtirish: asosiy qism", text: "Jarayon tahlili, integratsiyalarni sozlash, tekshirish, ishga tushirish" },
    uiux: { title: "UI/UX dizayn: asosiy qism", text: "Ssenariylar, tuzilma, ekranlar dizayni, Figma fayllari" },
    other: { title: "Loyiha: asosiy qism", text: "Vazifa tahlili va asosiy ish hajmi" },
  },
};

export const PROPOSAL_COPY: Record<DocLocale, ProposalCopy> = { ru, en, uz };
