import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import localFont from "next/font/local";
import { LeadContextCapture } from "@/components/site/LeadContextCapture";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { routing } from "@/i18n/routing";
import {
  SITE_NAME,
  SITE_URL,
  seoByLocale,
  localeUrl,
  languageAlternates,
  organizationJsonLd,
} from "@/lib/seo";
import "../globals.css";

// Шрифты лежат в репозитории (../fonts, OFL — см. ../fonts/LICENSES.json):
// один переменный woff2 на семейство, latin + cyrillic. next/font/google качал их
// на каждой сборке, и сборка на Vercel периодически падала внутри загрузчика —
// сборке сеть больше не нужна. Веса и CSS-переменные те же.
const unbounded = localFont({
  src: "../fonts/Unbounded.woff2",
  variable: "--font-unbounded",
  weight: "400 600",
  display: "swap",
});

const golos = localFont({
  src: "../fonts/GolosText.woff2",
  variable: "--font-golos",
  weight: "400 900",
  display: "swap",
});

const jetbrains = localFont({
  src: "../fonts/JetBrainsMono.woff2",
  variable: "--font-jetbrains",
  weight: "400 500",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#1a2238",
  colorScheme: "dark light",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const seo = seoByLocale[locale] ?? seoByLocale.ru;
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: seo.title,
      template: `%s · ${SITE_NAME}`,
    },
    description: seo.description,
    keywords: seo.keywords,
    applicationName: SITE_NAME,
    authors: [{ name: SITE_NAME }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    alternates: {
      canonical: localeUrl(locale),
      languages: languageAlternates(),
    },
    verification: {
      google: "K1irlh1clUwvZCKdyh2BXL3je9YFyj4kTZhv8ONsSLQ",
      yandex: "c817fa8aebc9d96b",
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: seo.title,
      description: seo.description,
      url: localeUrl(locale),
      locale: seo.ogLocale,
      images: [
        { url: "/opengraph-image", width: 1200, height: 630, alt: SITE_NAME },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: ["/opengraph-image"],
    },
    category: "technology",
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <html
      lang={locale}
      className={`${unbounded.variable} ${golos.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <script
          type="application/ld+json"
          // Organization + WebSite structured data for rich results.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd(locale)),
          }}
        />
        <NextIntlClientProvider>
          {/* Каркас (Header/Footer/Loader) — в странице: <SiteShell>, вариант выбирается постранично. */}
          {children}
        </NextIntlClientProvider>
        <LeadContextCapture />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
