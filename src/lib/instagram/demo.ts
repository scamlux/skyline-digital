/**
 * Demo data for /admin/instagram?demo=1 — only when NOT in production and
 * Supabase/Instagram are not configured, so the page can be seen and
 * screenshotted locally. Clearly labelled «Демо-данные» on the page; never
 * mixed with real rows. Listed in docs/DESIGN-GAPS.md.
 */
import { addDays, tashkentDay } from "./dates";
import type { IgDay, IgMedia } from "./types";

export function demoIgData(now = Date.now()): { days: IgDay[]; media: IgMedia[] } {
  const today = tashkentDay(now);
  const days: IgDay[] = [];
  let followers = 180;
  for (let i = 60; i >= 1; i--) {
    const day = addDays(today, -i);
    const wave = Math.sin(i / 3) * 0.35 + 1;
    const reach = Math.round((420 + (60 - i) * 14) * wave);
    const inter = Math.round(reach * (0.035 + ((i * 7) % 10) / 1000));
    const follows = Math.round(4 + (60 - i) / 6 + ((i * 13) % 5));
    const unfollows = Math.round(1 + ((i * 5) % 3));
    followers += follows - unfollows;
    days.push({
      day,
      followers_count: followers,
      follows_count: 210,
      media_count: 40 + Math.floor((60 - i) / 2),
      reach,
      views: Math.round(reach * 2.6),
      accounts_engaged: Math.round(inter * 0.7),
      total_interactions: inter,
      likes: Math.round(inter * 0.62),
      comments: Math.round(inter * 0.08),
      saves: Math.round(inter * 0.18),
      shares: Math.round(inter * 0.12),
      profile_links_taps: Math.round(reach / 120),
      follows,
      unfollows,
      errors: {},
      collected_at: new Date(now - 3 * 3600_000).toISOString(),
    });
  }
  const captions = [
    ["REELS", "VIDEO", "Сколько стоит сайт в Ташкенте в 2026 — честный разбор"],
    ["FEED", "CAROUSEL_ALBUM", "5 ошибок лендинга, из-за которых нет заявок"],
    ["REELS", "VIDEO", "Сделали сайт кофейне за 7 дней: до и после"],
    ["FEED", "IMAGE", "Кейс TGPG.UZ: +38% заявок после редизайна"],
    ["REELS", "VIDEO", "Вайбкодинг: прототип за вечер с ИИ"],
    ["FEED", "CAROUSEL_ALBUM", "Payme, Click или Uzum — что подключить магазину"],
    ["FEED", "IMAGE", "Команда Skyline: как мы работаем"],
    ["REELS", "VIDEO", "Радар: как найти клиентов без рекламы"],
  ] as const;
  const media: IgMedia[] = captions.map(([product, type, caption], i) => {
    const reel = product === "REELS";
    const reach = Math.round((reel ? 2400 : 900) / (1 + i * 0.15));
    const likes = Math.round(reach * (reel ? 0.05 : 0.07));
    const saves = Math.round(reach * (i === 1 ? 0.06 : 0.015));
    const shares = Math.round(reach * (reel ? 0.02 : 0.008));
    const comments = Math.round(reach * 0.006);
    return {
      id: `demo-${i}`,
      media_type: type,
      media_product_type: product,
      caption,
      permalink: null,
      thumbnail_url: null,
      posted_at: new Date(now - (i * 3 + 1) * 86_400_000).toISOString(),
      views: Math.round(reach * (reel ? 3.1 : 1.6)),
      reach,
      likes,
      comments,
      saves,
      shares,
      total_interactions: likes + comments + saves + shares,
      avg_watch_ms: reel ? 6400 - i * 300 : null,
      insights_at: new Date(now - 3 * 3600_000).toISOString(),
    };
  });
  return { days, media };
}
