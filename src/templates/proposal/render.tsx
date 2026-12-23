import "server-only";
import path from "node:path";
import { Font, renderToBuffer } from "@react-pdf/renderer";
import { buildProposal, type ProposalInput } from "./data";
import { ProposalDocument } from "./ProposalDocument";

/**
 * КП → PDF без браузера: доли секунды, без скачивания Chromium с GitHub и без
 * внешних картинок. Шрифты лежат рядом и попадают в функцию через
 * `outputFileTracingIncludes` (next.config.ts).
 */
const FONTS = path.join(process.cwd(), "src/templates/proposal/fonts");
const LONG_WORD = 20;

let ready = false;
function registerFonts() {
  if (ready) return;
  Font.register({
    family: "Golos",
    fonts: [
      { src: path.join(FONTS, "GolosText-Regular.ttf"), fontWeight: 400 },
      { src: path.join(FONTS, "GolosText-SemiBold.ttf"), fontWeight: 600 },
    ],
  });
  // Слова не переносим; режем только то, что иначе вылезет за поле (ссылки, «ааааа…»).
  Font.registerHyphenationCallback((word) =>
    word.length <= LONG_WORD ? [word] : (word.match(new RegExp(`.{1,${LONG_WORD}}`, "gu")) ?? [word]),
  );
  ready = true;
}

export async function renderProposalPdf(input: ProposalInput): Promise<Uint8Array> {
  registerFonts();
  return new Uint8Array(await renderToBuffer(<ProposalDocument data={buildProposal(input)} />));
}
