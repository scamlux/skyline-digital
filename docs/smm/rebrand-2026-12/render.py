"""Skyline Digital · Instagram profile kit in the «Референс» brand.

Renders highlight covers and highlight stories, 1080×1920 PNG, with Pillow.
Tokens 1:1 with contento/remotion/src/brand/skyline-ref.ts (= skyline-digital public/variants/ref.css).

usage: python3 render.py OUT_DIR
"""
import math, random, sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

OUT = sys.argv[1]
FONTS = "/home/claude/fonts"
PROJ = "/home/claude/skyline-digital/public/projects"
W, H = 1080, 1920

BG = (10, 10, 11)
SURFACE = (18, 18, 21)
TEXT = (242, 241, 236)
DIM = (140, 140, 134)
LINE = (255, 255, 255, 28)  # rgba(255,255,255,.11)
ACC = (39, 64, 107)
ACC_INK = (143, 166, 207)
POS = (136, 179, 156)
NEG = (207, 135, 147)

TOP = 400        # every story's content block starts here (same Y everywhere)
SIDE = 80        # left/right margin, symmetric
CW = W - 2 * SIDE
FOOT_Y = 1668


def F(weight, size):
    return ImageFont.truetype(f"{FONTS}/Onest-{weight}.ttf", size)


def text_w(s, font, tr=0.0):
    if not s:
        return 0
    return sum(font.getlength(c) for c in s) + tr * font.size * (len(s) - 1)


def draw_t(d, x, y, s, font, fill, tr=0.0):
    """Char-by-char text with tracking (em). y is the top of the line box."""
    for c in s:
        d.text((x, y), c, font=font, fill=fill)
        x += font.getlength(c) + tr * font.size
    return x


def wrap(s, font, maxw, tr=0.0):
    out = []
    for para in s.split("\n"):
        line = ""
        for word in para.split(" "):
            cand = (line + " " + word).strip()
            if text_w(cand, font, tr) <= maxw or not line:
                line = cand
            else:
                out.append(line)
                line = word
        out.append(line)
    return out


def block(d, x, y, s, font, fill, maxw, lh, tr=0.0, align="left"):
    lines = wrap(s, font, maxw, tr)
    for ln in lines:
        lx = x if align == "left" else x + (maxw - text_w(ln, font, tr)) / 2
        draw_t(d, lx, y, ln, font, fill, tr)
        y += lh
    return y


def base(glow_y=760, glow_r=520):
    img = Image.new("RGB", (W, H), BG)
    # accent glow
    g = Image.new("L", (W, H), 0)
    gd = ImageDraw.Draw(g)
    for i in range(60, 0, -1):
        r = glow_r * i / 60
        a = int(150 * (1 - i / 60) ** 1.6)
        gd.ellipse((W / 2 - r, glow_y - r, W / 2 + r, glow_y + r), fill=a)
    g = g.filter(ImageFilter.GaussianBlur(40))
    img = Image.composite(Image.new("RGB", (W, H), ACC), img, g.point(lambda v: v * 0.55))
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    # 4-column grid lines (.r-grid)
    for x in (270, 540, 810):
        od.line((x, 0, x, H), fill=(255, 255, 255, 14), width=1)
    img = Image.alpha_composite(img.convert("RGBA"), ov)
    # grain
    rnd = random.Random(7)
    noise = Image.effect_noise((W, H), 40).point(lambda v: v)
    noise = noise.convert("RGBA")
    noise.putalpha(10)
    img = Image.alpha_composite(img, noise)
    return img


def rrect(d, box, r, fill=None, outline=None, width=1):
    d.rounded_rectangle(box, r, fill=fill, outline=outline, width=width)


def eyebrow(d, y, label, color=ACC_INK):
    f = F(700, 28)
    d.ellipse((SIDE, y + 7, SIDE + 14, y + 21), fill=color)
    draw_t(d, SIDE + 32, y, label.upper(), f, DIM, 0.2)
    return y + 28


def footer(d, idx, total):
    d.line((SIDE, FOOT_Y, W - SIDE, FOOT_Y), fill=(40, 40, 44), width=1)
    f = F(800, 34)
    x = draw_t(d, SIDE, FOOT_Y + 30, "SKYLINE", f, TEXT, -0.03)
    draw_t(d, x + 1, FOOT_Y + 30, ".", f, ACC_INK)
    fl = F(600, 26)
    s = f"{idx:02d} / {total:02d}"
    draw_t(d, W - SIDE - text_w(s, fl, 0.12), FOOT_Y + 36, s, fl, DIM, 0.12)
    dom = "skyline-digital.uz"
    draw_t(d, (W - text_w(dom, fl, 0.04)) / 2, FOOT_Y + 36, dom, fl, DIM, 0.04)


def headline(d, y, s, size=96, maxw=CW, color=TEXT):
    f = F(800, size)
    return block(d, SIDE, y, s, f, color, maxw, int(size * 1.0), -0.04)


def body(d, y, s, size=40, color=DIM, maxw=CW):
    return block(d, SIDE, y, s, F(500, size), color, maxw, int(size * 1.32), -0.01)


def card_image(img, y, path, h=None):
    src = Image.open(path).convert("RGB")
    h = h or int(CW * src.height / src.width)
    sc = max(CW / src.width, h / src.height)
    src = src.resize((int(src.width * sc + 0.5), int(src.height * sc + 0.5)), Image.LANCZOS)
    ox = (src.width - CW) // 2
    src = src.crop((ox, 0, ox + CW, h))
    mask = Image.new("L", (CW, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, CW - 1, h - 1), 24, fill=255)
    img.paste(src, (SIDE, y), mask)
    d = ImageDraw.Draw(img)
    rrect(d, (SIDE, y, SIDE + CW - 1, y + h - 1), 24, outline=(255, 255, 255, 40), width=2)
    return y + h


def metrics(d, y, items):
    """2–3 hero numbers in a row, separated by hairlines."""
    n = len(items)
    cw = CW / n
    for i, (num, label) in enumerate(items):
        x = SIDE + i * cw
        if i:
            d.line((x, y + 6, x, y + 170), fill=(48, 48, 54), width=1)
        px = x + (0 if i == 0 else 32)
        fs = 96
        while fs > 56 and text_w(num, F(800, fs), -0.04) > cw - 64:
            fs -= 4
        draw_t(d, px, y + (96 - fs) * 0.8, num, F(800, fs), TEXT, -0.04)
        block(d, px, y + 118, label, F(500, 30), DIM, cw - 48, 38)
    return y + 190


def rows(d, y, items, marker="arrow", h=None, size=None, gap=20, bottom=1600):
    n = len(items)
    if h is None:
        h = int(max(110, min(210, (bottom - y - gap * (n - 1)) / n)))
    if size is None:
        size = 50 if h >= 190 else (46 if h >= 150 else 40)
    for i, it in enumerate(items):
        rrect(d, (SIDE, y, SIDE + CW, y + h), 20, fill=SURFACE, outline=(255, 255, 255, 30), width=1)
        mx = SIDE + 36
        cy = y + h / 2
        if marker == "num":
            draw_t(d, mx, cy - 20, f"{i + 1:02d}", F(700, 34), ACC_INK, 0.04)
            tx = mx + 84
        elif marker == "check":
            d.ellipse((mx, cy - 22, mx + 44, cy + 22), outline=POS, width=3)
            d.line((mx + 12, cy + 1, mx + 19, cy + 9, mx + 32, cy - 8), fill=POS, width=4, joint="curve")
            tx = mx + 72
        else:
            draw_t(d, mx, cy - 24, "→", F(600, 40), ACC_INK)
            tx = mx + 64
        lines = wrap(it, F(500, size), SIDE + CW - 36 - tx)
        ty = cy - len(lines) * size * 1.25 / 2 + 2
        for ln in lines:
            draw_t(d, tx, ty, ln, F(500, size), TEXT, -0.01)
            ty += size * 1.25
        y += h + gap
    return y - gap


def chips(d, y, items):
    f = F(600, 30)
    x = SIDE
    for it in items:
        w = text_w(it, f, 0.02) + 56
        if x + w > SIDE + CW:
            x = SIDE
            y += 80
        rrect(d, (x, y, x + w, y + 64), 32, outline=(255, 255, 255, 60), width=2)
        draw_t(d, x + 28, y + 14, it, f, TEXT, 0.02)
        x += w + 16
    return y + 64


def pill_cta(d, y, s):
    f = F(700, 36)
    w = text_w(s, f, 0.0) + 96
    x = SIDE
    rrect(d, (x, y, x + w, y + 92), 46, fill=ACC_INK)
    draw_t(d, x + 48, y + 24, s, f, BG)
    return y + 92


def bubble(d, y, s, side, time):
    f = F(500, 38)
    maxw = 640
    lines = wrap(s, f, maxw - 64)
    bw = max(max(text_w(l, f) for l in lines) + 64, 260)
    bh = len(lines) * 50 + 76
    x = SIDE if side == "l" else W - SIDE - bw
    fill = SURFACE if side == "l" else ACC
    rrect(d, (x, y, x + bw, y + bh), 28, fill=fill, outline=(255, 255, 255, 30), width=1)
    ty = y + 24
    for l in lines:
        draw_t(d, x + 32, ty, l, f, TEXT)
        ty += 50
    ft = F(500, 24)
    draw_t(d, x + bw - 32 - text_w(time, ft), y + bh - 40, time, ft, DIM)
    return y + bh


def save(img, name):
    p = os.path.join(OUT, name)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    img.convert("RGB").save(p, "PNG", optimize=True)
    return p


# ───────────────────────── covers ─────────────────────────
def icon(d, kind, cx, cy, s=220):
    k = s / 64
    def P(*pts):
        return [(cx + (x - 32) * k, cy + (y - 32) * k) for x, y in pts]
    w = max(3, int(1.7 * k))
    st = dict(fill=TEXT, width=w)
    if kind == "cases":
        d.rounded_rectangle(P((8, 14), (56, 50))[0] + P((56, 50))[0], 6 * k, outline=TEXT, width=w)
        d.line(P((24, 14), (24, 8), (40, 8), (40, 14)), **st, joint="curve")
        d.line(P((8, 30), (56, 30)), **st)
    elif kind == "services":
        for (a, b) in [((8, 8), (28, 28)), ((36, 8), (56, 28)), ((8, 36), (28, 56))]:
            d.rounded_rectangle(P(a)[0] + P(b)[0], 5 * k, outline=TEXT, width=w)
        d.ellipse(P((36, 36))[0] + P((56, 56))[0], outline=ACC_INK, width=w)
    elif kind == "price":
        # calculator
        d.rounded_rectangle(P((14, 6))[0] + P((50, 58))[0], 6 * k, outline=TEXT, width=w)
        d.rounded_rectangle(P((20, 12))[0] + P((44, 24))[0], 3 * k, outline=ACC_INK, width=w)
        for yy in (34, 42, 50):
            for xx in (22, 32, 42):
                c = P((xx, yy))[0]
                r = 2.2 * k
                d.ellipse((c[0] - r, c[1] - r, c[0] + r, c[1] + r), fill=TEXT)
    elif kind == "ai":
        d.line(P((32, 6), (37, 21), (52, 26), (37, 31), (32, 46), (27, 31), (12, 26), (27, 21), (32, 6)), **st, joint="curve")
        d.line(P((50, 42), (52, 48), (58, 50), (52, 52), (50, 58), (48, 52), (42, 50), (48, 48), (50, 42)), fill=ACC_INK, width=w, joint="curve")
    elif kind == "bots":
        d.rounded_rectangle(P((12, 20))[0] + P((52, 50))[0], 8 * k, outline=TEXT, width=w)
        d.line(P((32, 20), (32, 12)), **st)
        d.line(P((26, 12), (38, 12)), **st)
        for xx in (25, 39):
            c = P((xx, 34))[0]
            r = 3 * k
            d.ellipse((c[0] - r, c[1] - r, c[0] + r, c[1] + r), fill=ACC_INK)
        d.line(P((24, 43), (40, 43)), **st)
    elif kind == "contact":
        # paper plane (Telegram-like, generic)
        d.line(P((8, 30), (56, 10), (44, 54), (30, 38), (8, 30)), **st, joint="curve")
        d.line(P((30, 38), (56, 10)), fill=ACC_INK, width=w)


HIGHLIGHTS = [
    ("кейсы", "cases"), ("услуги", "services"), ("цены", "price"),
    ("AI", "ai"), ("боты", "bots"), ("связь", "contact"),
]


def cover(label, kind):
    img = base(glow_y=H / 2, glow_r=470)
    d = ImageDraw.Draw(img)
    icon(d, kind, W / 2, H / 2 - 70)
    f = F(700, 48)
    s = label.upper()
    tw = text_w(s, f, 0.2) + 34
    x = (W - tw) / 2
    y = H / 2 + 110
    d.ellipse((x, y + 15, x + 16, y + 31), fill=ACC_INK)
    draw_t(d, x + 34, y, s, f, DIM, 0.2)
    return img


# ───────────────────────── stories ─────────────────────────
def s_case(title, kind_line, desc, image, metric_items, chip_items, i, n, hl="кейсы"):
    img = base(glow_y=1100)
    d = ImageDraw.Draw(img)
    y = eyebrow(d, TOP, kind_line if kind_line.lower().startswith(hl.lower()) else f"{hl} · {kind_line}") + 40
    y = headline(d, y, title, 104) + 18
    y = body(d, y, desc, 40, DIM) + 44
    y = card_image(img, y, f"{PROJ}/{image}") + 72
    d = ImageDraw.Draw(img)
    if metric_items:
        y = metrics(d, y, metric_items)
    if chip_items:
        y = chips(d, y + 10, chip_items)
    footer(d, i, n)
    return img


def s_hero(hl, title, sub, i, n, cta=None, big=132, stats=None, tags=None):
    img = base(glow_y=900, glow_r=600)
    d = ImageDraw.Draw(img)
    y = eyebrow(d, TOP, hl) + 52
    y = headline(d, y, title, big) + 40
    y = body(d, y, sub, 46, DIM) + 64
    if cta:
        y = pill_cta(d, y, cta) + 64
    if stats:
        d.line((SIDE, 1380, W - SIDE, 1380), fill=(48, 48, 54), width=1)
        metrics(d, 1420, stats)
    if tags:
        rows(d, max(y, 1060), tags, "arrow", bottom=1600)
    footer(d, i, n)
    return img


def s_rows(hl, title, sub, items, marker, i, n, size=None, h=None):
    img = base(glow_y=1150)
    d = ImageDraw.Draw(img)
    y = eyebrow(d, TOP, hl) + 40
    y = headline(d, y, title, 92) + 22
    if sub:
        y = body(d, y, sub, 40, DIM) + 48
    else:
        y += 30
    rows(d, y, items, marker, h=h, size=size)
    footer(d, i, n)
    return img


def build():
    made = []
    for idx, (label, kind) in enumerate(HIGHLIGHTS, 1):
        made.append(save(cover(label, kind), f"covers/{idx}-{label}.png"))

    S = []
    # 1 · кейсы
    S += [("1-кейсы", [
        s_case("TGPG.UZ", "веб · 2026", "Корпоративный сайт инжиниринговой компании: газовая инфраструктура, каталог труб и техники.",
               "tgpg.jpg", [("13", "объектов в портфолио"), ("3", "языка"), ("CMS", "контент без разработчика")], None, 1, 4),
        s_case("Salom TV", "веб · 2025", "Онлайн-кинотеатр с эксклюзивами и ТВ-каналами на любом устройстве.",
               "salomtv.jpg", [("10 000+", "активных пользователей"), ("+38%", "подписок")], None, 2, 4),
        s_case("UZD+", "веб · 2024", "Фильмы, сериалы и ТВ в одном месте.",
               "uzdplus.jpg", [("1000+", "фильмов и сериалов"), ("+38%", "подписчиков")], None, 3, 4),
        s_case("Osnova", "веб · 2025", "Платформа для обучения цифровым профессиям и AI-навыкам.",
               "osnova.jpg", [("+3000", "активных пользователей"), ("+50%", "регистраций")], None, 4, 4),
    ])]
    # 2 · услуги
    S += [("2-услуги", [
        s_rows("услуги · сайты", "Сайты", "Под заявки, а не для галочки.",
               ["Лендинги", "Корпоративные сайты", "Интернет-магазины"], "arrow", 1, 5),
        s_rows("услуги · автоматизация", "Автоматизация", "Меньше ручной работы у менеджеров.",
               ["Telegram-боты", "Связка CRM, мессенджеров и таблиц", "Заявки сразу в Telegram"], "arrow", 2, 5),
        s_rows("услуги · AI", "AI-решения", "AI, который отвечает и разбирает за вас.",
               ["Чат-боты для клиентов", "Поиск по базе знаний", "Обработка документов"], "arrow", 3, 5),
        s_rows("услуги · приложения", "Веб и мобильные приложения", None,
               ["Личные кабинеты", "CRM и панели управления", "iOS и Android"], "arrow", 4, 5),
        s_rows("услуги · в каждом проекте", "Что входит всегда", None,
               ["Месяц поддержки после запуска", "Код и дизайн — ваши с первого дня", "Смета и сроки до старта"], "check", 5, 5),
    ])]
    # 3 · цены
    S += [("3-цены", [
        s_hero("цены", "Сколько стоит ваш проект?", "Посчитайте сами, до звонка и без «договоримся».", 1, 4,
               stats=[("5", "шагов"), ("2 мин", "на расчёт"), ("PDF", "смета и КП")]),
        s_rows("цены · калькулятор", "5 шагов", "Около 2 минут.",
               ["Тип проекта", "Функции", "Дополнительно", "О проекте", "Смета"], "num", 2, 4),
        s_rows("цены · что вы получите", "В конце — смета", None,
               ["Стоимость и состав работ", "Сроки", "Коммерческое предложение в PDF"], "check", 3, 4),
        s_hero("цены", "Калькулятор — первая ссылка в профиле", "Или напишите NARX в Direct — пришлём ссылку.", 4, 4, cta="Посчитать проект", big=112,
               stats=[("0", "звонков до сметы"), ("24/7", "калькулятор на сайте")]),
    ])]
    # 4 · AI
    S += [("4-AI", [
        s_case("GovBot", "AI · 2026", "AI-ассистент для получения информации о госуслугах.",
               "govbot.jpg", [("3", "языка поддержки"), ("+78%", "удовлетворённость пользователей")], None, 1, 3, hl="AI"),
        s_case("Contento", "AI · 2026", "Одна идея — готовый пакет: посты, изображения, видео и озвучка.",
               "contento.jpg", None, ["посты", "изображения", "видео", "озвучка"], 2, 3, hl="AI"),
        s_rows("AI · для вашего бизнеса", "Где AI окупается быстрее всего", None,
               ["Отвечает клиентам 24/7", "Находит ответ в ваших документах", "Обрабатывает документы"], "arrow", 3, 3),
    ])]
    # 5 · боты
    def bot1():
        img = base(glow_y=1100)
        d = ImageDraw.Draw(img)
        y = eyebrow(d, TOP, "боты") + 40
        y = headline(d, y, "Клиент пишет ночью — бот отвечает сразу", 92) + 70
        y = bubble(d, y, "Здравствуйте! Можно записаться на завтра?", "l", "23:40") + 28
        y = bubble(d, y, "Конечно. Свободно в 10:00, 12:30 и 16:00. Какое время удобно?", "r", "23:40") + 28
        y = bubble(d, y, "12:30", "l", "23:41") + 28
        bubble(d, y, "Записал вас на 12:30. Напомню утром.", "r", "23:41")
        footer(d, 1, 3)
        return img

    def bot2():
        img = base(glow_y=1150)
        d = ImageDraw.Draw(img)
        y = eyebrow(d, TOP, "боты · заявки") + 40
        y = headline(d, y, "Заявка не теряется", 92) + 22
        y = body(d, y, "Бот принимает её и сразу передаёт менеджеру в Telegram.", 40) + 56
        steps = [("01", "Клиент", "пишет боту или оставляет заявку"), ("02", "Бот", "уточняет имя, телефон и задачу"),
                 ("03", "Менеджер", "получает готовую заявку в Telegram")]
        for k, (n_, t, s) in enumerate(steps):
            rrect(d, (SIDE, y, SIDE + CW, y + 170), 24, fill=SURFACE, outline=(255, 255, 255, 30))
            draw_t(d, SIDE + 40, y + 34, n_, F(700, 34), ACC_INK, 0.04)
            draw_t(d, SIDE + 130, y + 28, t, F(800, 48), TEXT, -0.03)
            draw_t(d, SIDE + 130, y + 96, s, F(500, 34), DIM)
            y += 170
            if k < 2:
                draw_t(d, W / 2 - 14, y + 2, "↓", F(600, 44), ACC_INK)
                y += 60
        footer(d, 2, 3)
        return img

    S += [("5-боты", [
        bot1(), bot2(),
        s_rows("боты · связки", "Меньше ручной работы", "Бот связывает заявки с вашими системами.",
               ["CRM", "Google Таблицы", "Мессенджеры", "Оплата и уведомления"], "check", 3, 3),
    ])]
    # 6 · связь
    def contact2():
        img = base(glow_y=1100)
        d = ImageDraw.Draw(img)
        y = eyebrow(d, TOP, "связь · ключевые слова") + 40
        y = headline(d, y, "Напишите одно слово в Direct", 92) + 60
        for word, s in [("АУДИТ", "бесплатный разбор вашего сайта"), ("NARX", "ссылка на калькулятор цены")]:
            rrect(d, (SIDE, y, SIDE + CW, y + 260), 28, fill=SURFACE, outline=(255, 255, 255, 30))
            draw_t(d, SIDE + 48, y + 44, word, F(800, 110), TEXT, -0.03)
            draw_t(d, SIDE + 52, y + 178, s, F(500, 38), DIM)
            y += 290
        footer(d, 2, 3)
        return img

    def contact3():
        img = base(glow_y=1100)
        d = ImageDraw.Draw(img)
        y = eyebrow(d, TOP, "связь · контакты") + 40
        y = headline(d, y, "Пишите и звоните", 92) + 22
        y = body(d, y, "Отвечаем 24/7.", 40) + 56
        for lab, val in [("Telegram", "@nmmumar"), ("Телефон", "+998 77 126 03 22"), ("Сайт", "skyline-digital.uz")]:
            rrect(d, (SIDE, y, SIDE + CW, y + 168), 24, fill=SURFACE, outline=(255, 255, 255, 30))
            draw_t(d, SIDE + 40, y + 32, lab.upper(), F(700, 26), DIM, 0.2)
            draw_t(d, SIDE + 40, y + 78, val, F(700, 50), TEXT, -0.02)
            y += 188
        footer(d, 3, 3)
        return img

    S += [("6-связь", [
        s_hero("связь", "Как с нами связаться", "Напишите, позвоните или сразу посчитайте проект.", 1, 3,
               tags=["Direct: слово АУДИТ или NARX", "Telegram и телефон", "Калькулятор на сайте"]),
        contact2(), contact3(),
    ])]

    for folder, imgs in S:
        for k, im in enumerate(imgs, 1):
            made.append(save(im, f"stories/{folder}/{k:02d}.png"))
    return made


if __name__ == "__main__":
    for p in build():
        print(p)
