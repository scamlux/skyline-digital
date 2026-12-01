import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Охраняет self-hosted UI-шрифты (src/app/[locale]/layout.tsx).
 *
 * Раньше их скачивал `next/font/google` на каждой сборке, и сборка на Vercel
 * периодически падала внутри загрузчика шрифтов (Turbopack: «Can't resolve
 * @vercel/turbopack-next/internal/font/google/font»). Файлы теперь в репозитории,
 * сборке сеть не нужна — тесты держат это так и следят, что файлы те же,
 * что описаны в LICENSES.json (происхождение, лицензия, контрольная сумма).
 */
const FONTS_DIR = __dirname;
const LAYOUT = path.join(FONTS_DIR, "..", "[locale]", "layout.tsx");

interface LicenceRecord {
  file: string;
  css_variable: string;
  license: string;
  license_file: string;
  sha256: string;
}

const licences = JSON.parse(readFileSync(path.join(FONTS_DIR, "LICENSES.json"), "utf8")) as {
  fonts: LicenceRecord[];
};

const sha256 = (file: string): string => createHash("sha256").update(readFileSync(file)).digest("hex");

describe("UI fonts are self-hosted", () => {
  const layout = readFileSync(LAYOUT, "utf8");

  it("layout.tsx does not load fonts from Google at build time", () => {
    expect(layout).not.toMatch(/from ["']next\/font\/google["']/);
    expect(layout).toMatch(/from ["']next\/font\/local["']/);
  });

  it("describes exactly the three UI families", () => {
    expect(licences.fonts.map((f) => f.css_variable).sort()).toEqual([
      "--font-golos",
      "--font-jetbrains",
      "--font-unbounded",
    ]);
  });

  for (const record of licences.fonts) {
    const fontPath = path.join(FONTS_DIR, record.file);

    it(`${record.file}: committed, referenced by layout.tsx, variable kept`, () => {
      expect(existsSync(fontPath), `${fontPath} is missing`).toBe(true);
      expect(layout).toContain(`../fonts/${record.file}`);
      expect(layout).toContain(`variable: "${record.css_variable}"`);
    });

    it(`${record.file}: matches the checksum recorded in LICENSES.json`, () => {
      expect(sha256(fontPath)).toBe(record.sha256);
    });

    it(`${record.file}: OFL-1.1 with licence text next to the file`, () => {
      expect(record.license).toBe("OFL-1.1");
      expect(existsSync(path.join(FONTS_DIR, record.license_file))).toBe(true);
    });
  }
});
