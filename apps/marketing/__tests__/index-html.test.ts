import { readFileSync } from 'fs'
import { resolve } from 'path'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { PRICING_V3_PROMO_UNTIL, annualPromoNetCents, licenseNetCents } from '../../crm/src/lib/pricing-v2'

const html = readFileSync(resolve(__dirname, '../public/index.html'), 'utf-8')

const PROMO_END = Date.parse(PRICING_V3_PROMO_UNTIL)

/** Spustí skutočný skript stránky v danom čase (modul s odpočtom sa v jsdom nespúšťa). */
function openPage(nowMs: number, search = '') {
  const dom = new JSDOM(html, {
    url: `https://www.revolis.ai/${search}`,
    runScripts: 'dangerously',
    beforeParse(w) {
      w.Date.now = () => nowMs
    },
  })
  const doc = dom.window.document
  const text = (id: string) => (doc.getElementById(id)?.textContent ?? '').replace(/\u00a0/g, ' ')
  const setUsers = (n: number) => {
    const input = doc.getElementById('calcN') as HTMLInputElement
    input.value = String(n)
    input.dispatchEvent(new dom.window.Event('input'))
  }
  return { doc, text, setUsers, click: (id: string) => doc.getElementById(id)?.click() }
}

/** "1 234,50 €" -> 123450 centov */
const cents = (s: string) => Math.round(Number(s.replace(/[^\d,]/g, '').replace(',', '.')) * 100)

describe('public/index.html — kampaň cenník v3', () => {
  it('kalkulačka účtuje presne to, čo checkout v CRM, pre 1..50 maklérov', () => {
    const page = openPage(PROMO_END)
    for (let n = 1; n <= 50; n++) {
      page.setUsers(n)
      expect(cents(page.text('calcPrice')), `ročne, ${n}`).toBe(Math.round(licenseNetCents(n, 'year') / 12))
      expect(cents(page.text('calcYear')), `akcia, ${n}`).toBe(annualPromoNetCents(n))
    }
    page.click('billMonth')
    for (let n = 1; n <= 50; n++) {
      page.setUsers(n)
      expect(cents(page.text('calcPrice')), `mesačne, ${n}`).toBe(licenseNetCents(n, 'month'))
    }
  })

  it('názov plánu podľa počtu maklérov', () => {
    const page = openPage(PROMO_END)
    for (const [n, plan] of [[1, 'Start'], [2, 'Team'], [5, 'Team'], [6, 'Kancelária'], [10, 'Kancelária'], [11, 'Sieť'], [21, 'Sieť']] as const) {
      page.setUsers(n)
      expect(page.text('calcPlan')).toBe(plan)
    }
  })

  it('príklady v texte sedia s cenníkom', () => {
    expect(html).toContain('7 maklérov = 83 €, 10 maklérov = 110 €')
    expect(html).toContain('20 maklérov = 170 €, 30 maklérov = 214,44 €')
    expect(Math.round(licenseNetCents(30, 'year') / 12)).toBe(21444)
    for (const s of ['225 € namiesto 300 €', '450 € namiesto 600 €', '666 € namiesto 888 €', '1 044 € namiesto 1 392 €']) {
      expect(html).toContain(s)
    }
  })

  it('kredity sa na stránke nepredávajú, kým ich nepredáva checkout', () => {
    expect(html).not.toContain('0,75 €')
    expect(html).not.toMatch(/mesačné balíky|cr-grid|kreditov za/)
  })

  it('akcia 9 z 12 platí do termínu vrátane a potom zmizne v oboch režimoch platby', () => {
    const promoText = /3 mesiace|9 z 12|namiesto (300|600|888|1 392)/
    const visible = (doc: Document) => {
      const copy = doc.getElementById('cennik')!.cloneNode(true) as HTMLElement
      copy.querySelectorAll('[hidden]').forEach((el) => el.remove())
      return `${copy.textContent} ${doc.getElementById('faq')!.textContent}`
    }
    expect(visible(openPage(PROMO_END).doc)).toMatch(promoText)

    const after = openPage(PROMO_END + 1000)
    expect(visible(after.doc)).not.toMatch(promoText)
    after.setUsers(3)
    expect(after.text('calcYear')).toBe('780 €')
    after.click('billMonth')
    expect(visible(after.doc)).not.toMatch(promoText)
    after.click('billYear')
    expect(visible(after.doc)).not.toMatch(promoText)
  })

  it('pätička nesie prevádzkovateľa a právne odkazy', () => {
    const footer = openPage(PROMO_END).doc.querySelector('footer')!
    expect(footer.textContent).toContain('ONLINOVO, s. r. o.')
    expect(footer.textContent).toContain('IČO: 54166942')
    const hrefs = [...footer.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    for (const path of ['terms', 'privacy', 'cookies']) expect(hrefs).toContain(`https://app.revolis.ai/${path}`)
  })

  it('odpočet používa rolling Friday deadline bez hardcoded 23. 10.', () => {
    expect(html).not.toMatch(/23\. 10/)
    expect(html).not.toContain('2026-10-23')
    expect(html).toContain("import { fridayDeadline } from '/friday-deadline.js'")
    expect(html).toContain('class="js-friday-label"')
    expect((html.match(/class="js-friday-label"/g) ?? []).length).toBeGreaterThanOrEqual(8)
    expect(html).toContain('id="stickyTxt"')
    expect(html).toContain('id="faq"')
    expect(html).not.toContain('function expire()')
    expect(html).not.toMatch(/\bpilot\b/i)
  })

  it('garancia 100 % / 30 dní, bez "+50 €", bez slova pilot a bez mena referenčného klienta', () => {
    expect(html).toContain('do 30 dní vám vrátime 100 % peňazí')
    expect(html).not.toMatch(/\+ ?50 ?€/)
    expect(html).not.toMatch(/pilot/i)
    expect(html).not.toMatch(/smolko/i)
  })

  it('hero hovorí o rýchlosti a netvrdí funkcie, ktoré nie sú LIVE', () => {
    expect(html).toContain('Inzerát hotový za minúty.')
    expect(html).toContain('Dopyty v CRM samé.')
    expect(html).not.toMatch(/komu volať ako prvému/i)
    expect(html).not.toMatch(/virtuáln(y|y) staging|vyprázdnenie miestnosti|pôdorys|tiktok|reels/i)
    expect(html).not.toMatch(/watermark/i)
  })

  it('SEO: canonical a og:url na www, CTA vedú na registráciu a nesú UTM', () => {
    expect(html).toContain('<link rel="canonical" href="https://www.revolis.ai/">')
    expect(html).toContain('<meta property="og:url" content="https://www.revolis.ai/">')
    const ctas = (search: string) =>
      [...openPage(PROMO_END, search).doc.querySelectorAll<HTMLAnchorElement>('a.cta')].map((a) => a.href)
    expect(ctas('')).toEqual(Array(5).fill('https://app.revolis.ai/register'))
    expect(new Set(ctas('?utm_source=fb&x=1'))).toEqual(new Set(['https://app.revolis.ai/register?utm_source=fb']))
  })

  it('SEO title a description bez expirovanej akcie do 23. 10.', () => {
    const title =
      'Revolis.ai – AI CRM pre realitných maklérov | Inzerát hotový za minúty'
    const description =
      'AI CRM pre realitných maklérov na Slovensku: inzerát hotový za minúty, dopyty v CRM a denné priority. Vyskúšajte 14 dní zadarmo bez karty.'
    expect(html).toContain(`>${title}</title>`)
    expect(html).toContain(`data-after="${title}"`)
    expect(html).toContain(`content="${description}"`)
    expect(html).toContain(`data-after-content="${description}"`)
    expect(html).toContain(`property="og:title"`)
    expect(html).toContain(`property="og:description"`)
    const hero = html.slice(html.indexOf('<!-- HERO -->'), html.indexOf('<!-- PAIN -->'))
    expect(hero).not.toMatch(/23\. ?10/)
    expect(html.match(/<title[\s\S]*?<\/title>/)?.[0]).not.toMatch(/23\. ?10/)
  })

  it('odkazuje na blog z hlavičky aj päty', () => {
    expect(html).toContain('<a class="hlink" href="/blog">Blog pre maklérov</a>')
    expect((html.match(/href="\/blog">Blog pre maklérov<\/a>/g) ?? []).length).toBeGreaterThanOrEqual(2)
  })

  it('next.config presmeruje root na index.html cez rewrite', () => {
    const cfg = readFileSync(resolve(__dirname, '../next.config.ts'), 'utf-8')
    expect(cfg).toContain("source: '/', destination: '/index.html'")
  })

  it('počet miest: bez sľubu "zadarmo" pre role, ktoré CRM zatiaľ nevynucuje (SEAT-AUDIT)', () => {
    expect(html).toContain('Cena sa riadi počtom maklérov v tíme')
    expect(html).not.toMatch(/asistentka a back office sú zadarmo/)
  })

  it('prepínač ročne/mesačne: mesačné ceny = ročné × 1,2 a sú v kóde stránky', () => {
    expect(html).toContain('id="billToggle"')
    expect(html).toContain('id="billYear"')
    expect(html).toContain('id="billMonth"')
    // karty: mesačná cena bez záväzku = ročná základná cena × 1,2
    for (const [yearly, monthly] of [['25', '30'], ['50', '60'], ['74', '88,80'], ['116', '139,20']]) {
      expect(Math.round(Number(yearly) * 1.2 * 100) / 100).toBe(Number(monthly.replace(',', '.')))
      expect(html).toContain(`${monthly} € <small>/ mesiac</small>`)
    }
    {
      // Team: 2 makléri 50 € (mesačne 60 €), 3–5 maklérov 65 € (mesačne 78 €) — strop, nie skok
      expect(html).toContain('2 makléri 50 €, 3–5 maklérov 65 € spolu za celý tím')
      expect(html).toContain('2 makléri 60 €, 3–5 maklérov 78 € spolu za celý tím')
    }
    // príklady pre Kanceláriu a Sieť (mesačne): 7 = 99,60; 10 = 132; 20 = 204; 30 = 250 (od 21. variant A+)
    expect(html).toContain('7 maklérov = 99,60 €, 10 maklérov = 132 €')
    expect(html).toContain('20 maklérov = 204 €, 30 maklérov = 250 €')
  })

  it('výber plánu: 4 karty sú voliteľné (radio), n určuje vybraný plán a kalkulačku', () => {
    expect(html).toContain('id="planGrid"')
    for (const [plan, n] of [['start', '1'], ['team', '3'], ['office', '6'], ['network', '11']]) {
      expect(html).toContain(`data-plan="${plan}" data-n="${n}" role="radio" tabindex="0"`)
    }
    expect((html.match(/<div class="pick">/g) ?? []).length).toBe(4)
    // rozsahy plánov musia sedieť s cenníkom v3: 1 / 2–5 / 6–10 / 11+
    expect(html).toContain('function planKey(n){ return n<=1?"start":n<=5?"team":n<=10?"office":"network"; }')
    expect(html).toContain('addEventListener("click",function(){ selectPlan(card); })')
  })
})

describe('public/index.html — Nezávislosť a dáta', () => {
  const dom = new JSDOM(html, { url: 'https://www.revolis.ai/' })
  const section = dom.window.document.getElementById('nezavislost-a-data')!
  const text = (section.textContent ?? '').replace(/\s+/g, ' ')

  it('sekcia je na titulke (/ -> index.html), v hlavičke má odkaz a je pred cenníkom', () => {
    expect(section).not.toBeNull()
    expect(section.querySelector('h2')?.textContent).toContain('Nezávislosť a dáta')
    expect(html).toContain('<a class="hlink" href="#nezavislost-a-data">Nezávislosť a dáta</a>')
    expect(html.indexOf('id="nezavislost-a-data"')).toBeLessThan(html.indexOf('id="cennik"'))
  })

  it('nesie všetkých sedem tvrdení, ktoré platia po merge a aplikácii migrácie', () => {
    for (const claim of [
      'Nezávislí od realitiek a sietí',
      'Nekonkurujeme vám',
      'Dáta patria vašej agentúre',
      'Kontakty nepredávame ani neodovzdávame',
      'AI sa na vašich dátach neučí',
      'Export kedykoľvek',
      'Po skončení zmluvy dáta vymažeme do 30 dní',
    ]) {
      expect(text, claim).toContain(claim)
    }
    expect(text).toContain('bez výnimky')
    expect(text).toContain('najneskôr do 30 dní od skončenia zmluvy')
  })

  it('netvrdí dáta v EÚ a priznáva spracúvanie aj v USA', () => {
    expect(text).not.toMatch(/EÚ|Európsk|EU-only|EU only|GDPR/i)
    expect(text).toContain('aj v USA')
    expect(html).not.toMatch(/dáta v EÚ|dáta sú v EÚ|uložené v EÚ|Frankfurt/i)
  })

  it('bez cien, bez slova pilot a overovacie obdobie, bez inej garancie než 100 % do 30 dní', () => {
    expect(text).not.toMatch(/€|\d\s?(eur|euro)/i)
    expect(text).not.toMatch(/pilot|overovac/i)
    expect(text).not.toMatch(/garanc|záruk/i)
    expect(html).not.toMatch(/overovac/i)
  })

  it('odkazuje na VOP, DPA a zoznam dodávateľov; do FAQ sa premietli rovnaké záväzky', () => {
    const hrefs = [...section.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(expect.arrayContaining([
      'https://app.revolis.ai/terms',
      'https://app.revolis.ai/legal/dpa',
      'https://app.revolis.ai/legal/sub-processors',
    ]))
    const faq = dom.window.document.getElementById('faq')!.textContent ?? ''
    expect(faq).toContain('nepoužívame ich na tréning AI')
    expect(faq).toContain('do 30 dní')
    const footer = dom.window.document.querySelector('footer')!
    expect([...footer.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toContain('https://app.revolis.ai/legal/dpa')
  })

  it('používa len ikony, ktoré sú v stránke definované', () => {
    const defined = new Set([...dom.window.document.querySelectorAll('symbol')].map((s) => s.id))
    for (const use of section.querySelectorAll('use')) {
      expect(defined.has((use.getAttribute('href') ?? '').slice(1)), use.getAttribute('href') ?? '').toBe(true)
    }
  })
})
