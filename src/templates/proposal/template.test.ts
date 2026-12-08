import { describe, it, expect } from "vitest";
import { renderProposalHtml } from "./template";
import { computePricing } from "@/lib/pricing/engine";
import type { Proposal } from "@/lib/ai/schema";

const pricing = computePricing({
  projectType: "website",
  features: ["multilang", "cms"],
  addons: [],
  urgency: "normal",
});

const meta = { projectName: "Магазин обуви «Шаг»", clientName: "ООО Шаг", hasEmail: true };

const full: Proposal = {
  projectTitle: "Магазин обуви «Шаг»",
  infraNarrative: "Покупатели заходят в каталог обуви, вы правите товары в админке, заказы падают вам в Telegram.",
  summary: "Нужен интернет-магазин обуви с каталогом и приёмом заказов.",
  objectives: ["Запустить онлайн-витрину обуви", "Принимать заказы без звонков"],
  scope: ["Каталог", "Корзина", "Админка", "Интеграция оплаты"],
  designRationale: "Чистая витрина с акцентом на фото обуви, адаптив под мобильные.",
  recommendedStack: ["Next.js", "PostgreSQL"],
  processIntro: "Путь покупателя обуви — от поиска до оплаченного заказа.",
  processSteps: [
    { title: "Ищет обувь", text: "Находит вас в поиске или рекламе." },
    { title: "Смотрит каталог", text: "Фильтрует по размеру и цвету." },
    { title: "Кладёт в корзину", text: "Выбирает пару и оформляет." },
    { title: "Оплачивает", text: "Онлайн-оплата, заказ падает вам." },
  ],
  checklistIntro: "Понадобятся фото обуви и каталог с ценами.",
  stageDeliverables: ["Дизайн витрины", "Каталог и корзина", "Оплата и админка", "Тесты и запуск"],
  whyUs: "Делаем магазины под ключ — от дизайна до оплаты.",
  nextStep: "Пришлите каталог обуви — подготовим финальное КП.",
};

describe("renderProposalHtml — строгий по-слайдовый шаблон", () => {
  it("рендерит уникальный контент клиента на всех слайдах", () => {
    const html = renderProposalHtml({ fxRate: 12000, proposal: full, pricing, configuration: {
      projectType: "website", features: ["multilang", "cms"], addons: [], urgency: "normal",
    }, meta });
    // Клиенто-специфичные нарративы каждого слайда присутствуют.
    expect(html).toContain("каталог обуви");
    expect(html).toContain("Путь покупателя обуви");
    expect(html).toContain("Ищет обувь");
    expect(html).toContain("Дизайн витрины");
    expect(html).toContain("Делаем магазины под ключ");
    expect(html).toContain("Пришлите каталог обуви");
    // Числа движка на месте, "undefined" нигде не протекло.
    expect(html).not.toContain("undefined");
  });

  it("устойчив к старой схеме КП (features/recommendations/nextSteps)", () => {
    // Смета, выданная до рефактора: старые поля, новых нет.
    const legacy = {
      projectTitle: "Старый проект",
      summary: "Старое описание.",
      objectives: ["Цель 1"],
      scope: ["Работа 1"],
      recommendedStack: ["Next.js"],
      features: ["Функция 1", "Функция 2"],
      recommendations: ["Рекомендуем созвон"],
      nextSteps: ["Свяжемся с вами"],
    } as unknown as Proposal;
    const html = renderProposalHtml({ fxRate: 12000, proposal: legacy, pricing, configuration: {
      projectType: "website", features: [], addons: [], urgency: "normal",
    }, meta });
    expect(html).not.toContain("undefined");
    // Миграция старых полей: nextSteps[0] → слайд закрытия.
    expect(html).toContain("Свяжемся с вами");
    // Дефолтные процессные шаги подставлены (слайд 4 не падает).
    expect(html).toContain("Путь клиента");
  });

  it("слайд 7: рыночная таблица команды и единая цена клиента", () => {
    const html = renderProposalHtml({ fxRate: 12000, proposal: full, pricing, configuration: {
      projectType: "website", features: [], addons: [], urgency: "normal",
    }, meta });
    const slide7 = html.slice(html.indexOf("Сумма проекта"), html.indexOf("График оплаты"));
    // Таблица «сотрудник · загрузка · месяцы · ставка · сумма» (§9), а не наши часы.
    expect(slide7).toContain("Сотрудник");
    expect(slide7).toContain("Разработчик");
    expect(slide7).toContain("Контент-менеджер");
    expect(slide7).not.toContain("$/ч");
    // «ВАША ЦЕНА» — та же цифра, что в заявке и Telegram: середина вилки до $50.
    const quote = Math.round((pricing.totalMin + pricing.totalMax) / 2 / 50) * 50;
    expect(slide7).toContain(`$${quote.toLocaleString("en-US")}`);
  });

  it("слайд 6: этапы не выходят за срок проекта, сноска склоняет «неделя»", () => {
    const html = renderProposalHtml({ fxRate: 12000, proposal: full, pricing, configuration: {
      projectType: "website", features: [], addons: [], urgency: "normal",
    }, meta });
    const w = pricing.estimatedWeeks;
    expect(html).not.toMatch(new RegExp(`${w + 1}\\s*неделя`));
    expect(html).not.toContain("1–2 неделя");
    expect(html).toMatch(/Срок всего проекта — \d+ недел[яиь]/);
  });

  it("слайд 7: у срочного проекта рынок тоже со срочностью, якорь «выгода» на месте", () => {
    const urgentPricing = computePricing({ projectType: "webApp", features: [], addons: [], urgency: "urgent" });
    const html = renderProposalHtml({ fxRate: 12650, proposal: full, pricing: urgentPricing, configuration: {
      projectType: "webApp", features: [], addons: [], urgency: "urgent",
    }, meta });
    const slide7 = html.slice(html.indexOf("Сумма проекта"), html.indexOf("График оплаты"));

    expect(slide7).toContain("Срочный запуск (+35%)");
    expect(slide7).toContain("выгода");
  });
});

