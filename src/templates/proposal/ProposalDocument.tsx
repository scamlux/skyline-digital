import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { CONTACT_LINKS } from "@/lib/contact";
import { printable as t, type ProposalData } from "./data";

/**
 * КП: обычный деловой документ A4. Без фиксированных высот — текст любой длины
 * переносится на следующую страницу и не обрезается (старые слайды 1280×720
 * обрезали). Один акцентный цвет, таблицы, списки.
 */
const INK = "#1A1A1A";
const GREY = "#5B6470";
const LINE = "#D9DEE5";
const BLUE = "#0B4EA2";
const TINT = "#F3F6FA";

const s = StyleSheet.create({
  page: { fontFamily: "Golos", fontSize: 10, color: INK, paddingTop: 38, paddingBottom: 54, paddingHorizontal: 46 },
  // lineHeight здесь, а не на Page: иначе react-pdf теряет текст с `render` (номер страницы).
  body: { fontSize: 10, lineHeight: 1.45 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  brand: { fontSize: 12, fontWeight: 600 },
  grey: { color: GREY },
  kicker: { marginTop: 20, color: GREY },
  h1: { fontSize: 21, lineHeight: 1.25, fontWeight: 600, marginTop: 3 },
  facts: { flexDirection: "row", backgroundColor: TINT, marginTop: 14, padding: 12 },
  fact: { flex: 1, paddingRight: 10 },
  factValue: { fontSize: 16, lineHeight: 1.3, fontWeight: 600 },
  section: { marginTop: 16 },
  h2: { fontSize: 13, lineHeight: 1.3, fontWeight: 600, color: BLUE, marginBottom: 6 },
  tr: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: LINE, paddingVertical: 4 },
  head: { borderBottomColor: INK, color: GREY },
  main: { flex: 1, paddingRight: 14 },
  num: { width: 120, textAlign: "right" },
  total: { borderBottomWidth: 0, fontWeight: 600, fontSize: 12 },
  li: { flexDirection: "row", marginBottom: 1.5 },
  dash: { width: 13, color: BLUE },
  footer: { position: "absolute", left: 46, right: 46, bottom: 24, fontSize: 8.5, color: GREY },
  next: { backgroundColor: TINT, padding: 12, marginTop: 16 },
  link: { color: BLUE, textDecoration: "none" },
});

function Section({ title, children, wrap = false }: { title: string; children: ReactNode; wrap?: boolean }) {
  return (
    <View style={s.section} wrap={wrap}>
      <Text style={s.h2} minPresenceAhead={60}>{t(title)}</Text>
      {children}
    </View>
  );
}

function List({ items }: { items: string[] }) {
  return items.map((item, i) => (
    <View key={i} style={s.li} wrap={false}>
      <Text style={s.dash}>–</Text>
      <Text style={{ flex: 1 }}>{t(item)}</Text>
    </View>
  ));
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={s.fact}>
      <Text style={s.grey}>{t(label)}</Text>
      <Text style={s.factValue}>{value}</Text>
      {sub ? <Text style={s.grey}>{t(sub)}</Text> : null}
    </View>
  );
}

function PayRow({ label, sum }: { label: string; sum: { usd: string; uzs: string } }) {
  return (
    <View style={s.tr} wrap={false}>
      <Text style={s.main}>{t(label)}</Text>
      <Text style={[s.num, { fontWeight: 600 }]}>{sum.usd}</Text>
      <Text style={[s.num, s.grey]}>{t(sum.uzs)}</Text>
    </View>
  );
}

export function ProposalDocument({ data: d }: { data: ProposalData }) {
  const c = d.copy;
  const hasTask = d.task && (d.task.summary || d.task.goals.length > 0);
  return (
    <Document title={`${t(c.title)}: ${d.project}`} author="Skyline Digital">
      <Page size="A4" style={s.page}>
        <View style={s.body}>
        <View style={s.row}>
          <Text style={s.brand}>Skyline Digital</Text>
          <Text style={s.grey}>
            {d.number ? `${c.number} ${d.number}   ` : ""}{t(c.date)} {d.date}
          </Text>
        </View>

        <Text style={s.kicker}>{t(c.title)}</Text>
        <Text style={s.h1}>{d.project}</Text>
        {d.client ? <Text style={[s.grey, { marginTop: 3 }]}>{t(c.client)}: {d.client}</Text> : null}

        <View style={s.facts} wrap={false}>
          <Fact label={c.price} value={d.price.usd} sub={d.price.uzs} />
          <Fact label={c.term} value={t(d.term)} />
          <Fact label={c.validUntil} value={d.validUntil} />
        </View>

        {hasTask && d.task ? (
          <Section title={c.task} wrap>
            {d.task.summary ? <Text style={{ marginBottom: 5 }}>{d.task.summary}</Text> : null}
            <List items={d.task.goals} />
          </Section>
        ) : null}

        <Section title={c.included} wrap>
          <View style={[s.tr, s.head]} wrap={false}>
            <Text style={s.main}>{t(c.colItem)}</Text>
            <Text style={s.num}>{t(c.colPrice)}</Text>
          </View>
          {d.items.map((item, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <View style={s.main}>
                <Text>{t(item.title)}</Text>
                {item.text ? <Text style={[s.grey, { fontSize: 9 }]}>{t(item.text)}</Text> : null}
              </View>
              <Text style={s.num}>{t(item.price)}</Text>
            </View>
          ))}
          <View style={[s.tr, s.total]} wrap={false}>
            <Text style={s.main}>{t(c.total)}</Text>
            <Text style={s.num}>{d.price.usd}</Text>
          </View>
        </Section>

        <Section title={c.excluded}>
          <List items={d.excluded} />
          <Text style={[s.grey, { marginTop: 3 }]}>{t(c.excludedNote)}</Text>
        </Section>

        <Section title={c.stages}>
          <View style={[s.tr, s.head]}>
            <Text style={s.main}>{t(c.colStage)}</Text>
            <Text style={s.num}>{t(c.colWeeks)}</Text>
          </View>
          {d.stages.map((stage, i) => (
            <View key={i} style={s.tr}>
              <Text style={s.main}>{i + 1}. {t(stage.name)}</Text>
              <Text style={s.num}>{stage.weeks}</Text>
            </View>
          ))}
        </Section>

        <Section title={c.payment}>
          <PayRow label={c.prepay} sum={d.prepay} />
          <PayRow label={c.postpay} sum={d.postpay} />
          <View style={{ marginTop: 6 }}>
            {d.notes.map((n, i) => <Text key={i} style={s.grey}>{t(n)}</Text>)}
          </View>
        </Section>

        <Section title={c.needs}>
          <List items={d.needs} />
        </Section>

        <View style={s.next} wrap={false}>
          <Text style={s.h2}>{t(c.next)}</Text>
          <Text>{t(c.nextText)}</Text>
          <View style={[s.row, { marginTop: 8 }]}>
            <Link src={CONTACT_LINKS.telegram} style={s.link}>{d.contacts.telegram}</Link>
            <Link src={CONTACT_LINKS.phone} style={s.link}>{d.contacts.phone}</Link>
            <Link src={CONTACT_LINKS.email} style={s.link}>{d.contacts.email}</Link>
            {d.onlineUrl ? <Link src={d.onlineUrl} style={s.link}>{t(c.online)}</Link> : null}
          </View>
        </View>

        </View>

        <View style={[s.row, s.footer]} fixed>
          <Text>skyline-digital.uz</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
