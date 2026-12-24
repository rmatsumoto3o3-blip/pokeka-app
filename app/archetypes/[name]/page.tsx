import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { unstable_cache } from 'next/cache'
import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import Footer from '@/components/Footer'
import AdPlaceholder from '@/components/AdPlaceholder'
import { loadMergedPokemonEnvDecks } from '@/lib/pokemonEnvDecks'
import { getDeckDataAction } from '@/app/actions'
import type { CardData } from '@/lib/deckParser'

// 採用率（アーキタイプ別カード採用率）。現環境デッキ(environmentDecks)のデッキコードを展開して集計。
// カード画像もコード展開由来。Supabase不使用。UIは従来どおり。

export const revalidate = 86400
export const dynamicParams = true

interface Props { params: Promise<{ name: string }> }

interface AggCard {
    card_name: string
    image_url: string | null
    supertype: string | null
    subtypes: string[] | null
    total_qty: number
    adoption_count: number
    total_decks: number
}

const CATEGORY_ORDER = ['Pokemon', 'Goods', 'Tool', 'Supporter', 'Stadium', 'Energy'] as const
const CATEGORY_LABEL: Record<string, string> = {
    Pokemon: 'ポケモン', Goods: 'グッズ', Tool: 'ポケモンのどうぐ', Supporter: 'サポート', Stadium: 'スタジアム', Energy: 'エネルギー',
}
function categoryOf(supertype: string | null, subtypes: string[] | null): string {
    if (supertype === 'Pokémon') return 'Pokemon'
    if (supertype === 'Energy') return 'Energy'
    const s = subtypes?.[0] || ''
    if (s === 'Supporter') return 'Supporter'
    if (s === 'Stadium') return 'Stadium'
    if (s === 'Pokémon Tool') return 'Tool'
    return 'Goods'
}
function safeDecodeName(raw: string): string {
    let d = raw
    try { d = decodeURIComponent(raw) } catch { return raw }
    if (/%[0-9A-Fa-f]{2}/.test(d)) { try { d = decodeURIComponent(d) } catch { /* keep */ } }
    return d
}

// 同時実行数を絞って公式サイトへの一斉アクセスを避ける
async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
    const out: R[] = new Array(items.length)
    let i = 0
    async function worker() { while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx]) } }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
    return out
}

type Adoption = Record<string, { totalDecks: number; cards: AggCard[] }>

// 現環境デッキを全部展開し、アーキタイプ別のカード採用率を一括算出（24hキャッシュ・全ページ共有）。
const getCurrentAdoptionCached = unstable_cache(
    async (): Promise<Adoption> => {
        try {
            const decks = (await loadMergedPokemonEnvDecks()) as { deckCode?: string; archetype?: string }[]
            const targets = decks.filter(d => d.deckCode && (d.archetype || '').trim())

            const expanded = await mapLimit(targets, 6, async (d): Promise<{ archetype: string; cards: CardData[] }> => {
                const archetype = (d.archetype || '').trim()
                try {
                    const res = await getDeckDataAction(d.deckCode as string)
                    return { archetype, cards: (res.success && res.data) ? res.data : [] }
                } catch { return { archetype, cards: [] } }
            })

            type Acc = { supertype?: string; subtypes?: string[]; qty: number; count: number; img?: string }
            const byArch = new Map<string, { total: number; agg: Map<string, Acc> }>()
            for (const e of expanded) {
                if (!e.archetype || !e.cards || e.cards.length === 0) continue
                let g = byArch.get(e.archetype)
                if (!g) { g = { total: 0, agg: new Map() }; byArch.set(e.archetype, g) }
                g.total += 1
                for (const c of e.cards) {
                    const nm = (c.name || '').trim()
                    if (!nm) continue
                    const cur = g.agg.get(nm) || { supertype: c.supertype, subtypes: c.subtypes, qty: 0, count: 0, img: c.imageUrl }
                    cur.qty += (c.quantity || 0)
                    cur.count += 1
                    if (!cur.img && c.imageUrl) cur.img = c.imageUrl
                    g.agg.set(nm, cur)
                }
            }

            const out: Adoption = {}
            for (const [archetype, g] of byArch) {
                out[archetype] = {
                    totalDecks: g.total,
                    cards: Array.from(g.agg.entries())
                        .map(([card_name, v]) => ({
                            card_name, image_url: v.img || null, supertype: v.supertype || null, subtypes: v.subtypes || null,
                            total_qty: v.qty, adoption_count: v.count, total_decks: g.total,
                        }))
                        .sort((a, b) => b.adoption_count - a.adoption_count),
                }
            }
            return out
        } catch { return {} }
    },
    ['current-adoption-pokemon'],
    { revalidate: 86400 },
)

type ArchDeck = { deckCode: string; eventName: string; eventDate: string; rank: string }

// アーキタイプ別の入賞デッキ一覧（内部リンク用・Firebase生データ）。
const getArchetypeDecksCached = unstable_cache(
    async (): Promise<Record<string, ArchDeck[]>> => {
        try {
            const decks = (await loadMergedPokemonEnvDecks()) as { deckCode?: string; archetype?: string; eventName?: string; eventDate?: string; rank?: string }[]
            const out: Record<string, ArchDeck[]> = {}
            for (const d of decks) {
                const arch = (d.archetype || '').trim()
                if (!arch || !d.deckCode) continue
                    ; (out[arch] ||= []).push({ deckCode: d.deckCode, eventName: d.eventName || '', eventDate: d.eventDate || '', rank: d.rank || '' })
            }
            return out
        } catch { return {} }
    },
    ['archetype-decks-pokemon'],
    { revalidate: 86400 },
)

// 既知アーキタイプをビルド時に静的生成（重い全件集計はビルドで1回だけ共有される）。
// これにより本番の実ルートはCDN配信＝サーバー関数ゼロになり、
// デプロイ直後のキャッシュ冷え時に多数リクエストが同時に重い集計を走らせてOOM/タイムアウトする問題を防ぐ。
// Firebase未設定のローカルビルドでは空配列になりオンデマンド描画にフォールバックする（本番のみ全件プリレンダ）。
export async function generateStaticParams(): Promise<{ name: string }[]> {
    try {
        const archDecksMap = await getArchetypeDecksCached()
        return Object.keys(archDecksMap)
            .filter((n) => n.trim())
            .map((name) => ({ name: encodeURIComponent(name) }))
    } catch { return [] }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { name } = await params
    const decoded = safeDecodeName(name)
    const encoded = encodeURIComponent(decoded)
    const title = `${decoded}デッキ レシピ・採用率｜ポケカ最新環境`
    const description = `ポケカ「${decoded}」デッキのレシピと採用カード・採用率。大会入賞デッキから集計した最新環境のリアルな構築を、代表デッキレシピ（60枚）とカードごとの採用率・平均枚数で確認できます。`
    return {
        title, description,
        keywords: [`${decoded} デッキ`, `${decoded} デッキレシピ`, `${decoded} 採用率`, `${decoded} 構築`, `${decoded} 環境`, `${decoded} 優勝`, 'ポケカ 環境デッキ', 'ポケモンカード'],
        openGraph: { title: `${decoded}デッキの採用カード・採用率 | PokéLix`, description, url: `https://www.pokelix.jp/archetypes/${encoded}`, siteName: 'PokéLix（ポケリス）', locale: 'ja_JP', type: 'website' },
        alternates: { canonical: `https://www.pokelix.jp/archetypes/${encoded}` },
    }
}

export default async function ArchetypePage({ params }: Props) {
    const { name } = await params
    const decoded = safeDecodeName(name)

    // まず軽量なアーキタイプ一覧（デッキのメタ情報のみ・カード取得なし）で存在チェック。
    // 無効な名前（ボットの総当たり等）は、重い全件カード集計を走らせる前にここで404にする。
    const archDecksMap = await getArchetypeDecksCached()
    if (!archDecksMap[decoded]) notFound()
    const archDecks = (archDecksMap[decoded] || []).slice(0, 12)

    const all = await getCurrentAdoptionCached()
    const data = all[decoded]
    if (!data || data.cards.length === 0) notFound()

    const list = data.cards
    const totalDecks = data.totalDecks

    // データ由来の説明本文（アーキタイプ固有のユニークテキスト＝SEO本文）
    const pct = (c: AggCard) => Math.round((c.adoption_count / c.total_decks) * 100)
    const topPokes = list.filter((c) => categoryOf(c.supertype, c.subtypes) === 'Pokemon').slice(0, 4)
    const topTrainers = list.filter((c) => ['Goods', 'Supporter', 'Tool', 'Stadium'].includes(categoryOf(c.supertype, c.subtypes))).slice(0, 3)
    const introText =
        `「${decoded}」デッキは、直近の大会入賞デッキ${totalDecks}件を集計したポケカ最新環境のデッキです。` +
        (topPokes.length ? `主軸となるポケモンは${topPokes.map((c) => `${c.card_name}（採用率${pct(c)}%）`).join('、')}。` : '') +
        (topTrainers.length ? `トレーナーズでは${topTrainers.map((c) => `${c.card_name}（${pct(c)}%）`).join('、')}などの採用率が高い構築です。` : '')

    // 代表構築（優勝→無ければ先頭）のデッキレシピをテキスト掲載（"○○デッキ レシピ"需要＋本文量）
    const repDeck = archDecks.find((d) => d.rank === '優勝') || archDecks[0] || null
    let repCards: CardData[] = []
    if (repDeck) {
        try { const r = await getDeckDataAction(repDeck.deckCode); if (r.success && r.data) repCards = r.data } catch { /* noop */ }
    }
    const repByCat: Record<string, CardData[]> = {}
    for (const c of repCards) {
        const cat = categoryOf(c.supertype, (c.subtypes as string[] | undefined) || null)
        ; (repByCat[cat] ||= []).push(c)
    }
    const repTotal = repCards.reduce((s, c) => s + (c.quantity || 0), 0)

    // FAQ（データ由来・ユニーク）
    const faqs = [
        { q: `${decoded}デッキで採用率が高いカードは？`, a: topPokes.length ? `${topPokes.map((c) => `${c.card_name}（${pct(c)}%）`).join('、')} などの採用率が高いです。` : '大会入賞デッキから集計した採用率を掲載しています。' },
        { q: `${decoded}デッキのレシピはどこで見られますか？`, a: `本ページに代表的な入賞デッキの60枚レシピを掲載しています。各デッキはデッキコードから公式リストの確認と「一人回し」ができます。` },
        { q: `${decoded}デッキの採用率データの出典は？`, a: `直近の大会（シティリーグ等）の入賞デッキ${totalDecks}件を集計しています。` },
    ]

    const byCategory: Record<string, AggCard[]> = {}
    list.forEach((c) => {
        const cat = categoryOf(c.supertype, c.subtypes)
        if (!byCategory[cat]) byCategory[cat] = []
        byCategory[cat].push(c)
    })

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Article',
                headline: `${decoded}デッキの採用カード・採用率`,
                description: `${decoded}デッキで採用されているカードと採用率。直近の大会${totalDecks}デッキをもとに集計。`,
                inLanguage: 'ja',
                author: { '@type': 'Organization', name: 'PokéLix' },
                publisher: { '@type': 'Organization', name: 'PokéLix', logo: { '@type': 'ImageObject', url: 'https://www.pokelix.jp/icon.png' } },
                mainEntity: { '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.slice(0, 20).map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.card_name })) },
            },
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'ホーム', item: 'https://www.pokelix.jp' },
                    { '@type': 'ListItem', position: 2, name: '採用率', item: 'https://www.pokelix.jp/archetypes' },
                    { '@type': 'ListItem', position: 3, name: decoded, item: `https://www.pokelix.jp/archetypes/${encodeURIComponent(decoded)}` },
                ],
            },
            {
                '@type': 'FAQPage',
                mainEntity: faqs.map((f) => ({
                    '@type': 'Question', name: f.q,
                    acceptedAnswer: { '@type': 'Answer', text: f.a },
                })),
            },
        ],
    }

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
            <PublicHeader />

            <main className="flex-grow pt-24 pb-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-5xl mx-auto">
                    <div className="mb-8">
                        <Link href="/" className="text-sm text-pink-600 hover:text-pink-800 font-medium">← トップに戻る</Link>
                        <h1 className="text-2xl md:text-4xl font-extrabold text-gray-900 mt-3 mb-2">
                            {decoded}デッキ レシピ・採用カード・採用率【ポケカ最新環境】
                        </h1>
                        <p className="text-gray-700 text-sm md:text-base leading-relaxed">
                            {introText}
                        </p>
                    </div>

                    {/* 広告（リーダーボード） */}
                    <div className="mb-8">
                        <AdPlaceholder slot="5651129539" format="leaderboard" className="mx-auto" />
                    </div>

                    {/* 内部リンク：このアーキの入賞デッキ（各デッキ詳細＝一人回しへ） */}
                    {archDecks.length > 0 && (
                        <section className="mb-8 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6">
                            <h2 className="text-lg font-bold text-gray-800 mb-3 flex items-center gap-2">
                                <span className="w-1.5 h-5 bg-gradient-to-b from-amber-400 to-orange-500 rounded-full"></span>
                                {decoded}の入賞デッキ一覧
                                <span className="text-sm font-normal text-gray-400">{archDecks.length}件</span>
                            </h2>
                            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1">
                                {archDecks.map((d) => (
                                    <li key={d.deckCode} className="border-b border-gray-50">
                                        <Link href={`/env/${encodeURIComponent(d.deckCode)}`} className="flex items-center justify-between py-2.5 hover:text-blue-600">
                                            <span className="text-sm text-gray-700 truncate">
                                                {d.eventName || '大会デッキ'}
                                                {d.eventDate && <span className="text-gray-400"> ・ {d.eventDate}</span>}
                                            </span>
                                            {d.rank && <span className="text-xs font-bold text-amber-700 shrink-0 ml-2">{d.rank}</span>}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-3 text-xs text-gray-500">各デッキをタップすると、デッキリストの確認とそのまま「一人回し」ができます。</p>
                        </section>
                    )}

                    {/* 代表構築（デッキレシピ・テキスト）＝"○○デッキ レシピ"需要の受け皿＋本文量 */}
                    {repCards.length > 0 && (
                        <section className="mb-8 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6">
                            <h2 className="text-lg font-bold text-gray-800 mb-1 flex items-center gap-2">
                                <span className="w-1.5 h-5 bg-gradient-to-b from-emerald-400 to-teal-500 rounded-full"></span>
                                {decoded}デッキ 代表構築（デッキレシピ・{repTotal}枚）
                            </h2>
                            <p className="text-xs text-gray-500 mb-4">
                                {repDeck?.rank ? `${repDeck.rank}構築の一例` : '入賞構築の一例'}
                                {repDeck?.eventName ? `（${repDeck.eventName}${repDeck.eventDate ? '・' + repDeck.eventDate : ''}）` : ''}。
                                デッキコード <span className="font-mono text-gray-600">{repDeck?.deckCode}</span>
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
                                {CATEGORY_ORDER.filter((cat) => repByCat[cat]?.length).map((cat) => {
                                    const catCount = repByCat[cat].reduce((s, c) => s + (c.quantity || 0), 0)
                                    return (
                                        <div key={cat}>
                                            <h3 className="text-sm font-bold text-gray-700 border-b border-gray-100 pb-1 mb-1.5">
                                                {CATEGORY_LABEL[cat]} <span className="text-gray-400 font-normal">{catCount}</span>
                                            </h3>
                                            <ul className="space-y-0.5">
                                                {repByCat[cat].map((c, i) => (
                                                    <li key={c.name + i} className="flex items-baseline text-sm text-gray-800">
                                                        <span className="w-6 text-right font-bold text-gray-500 shrink-0">{c.quantity}</span>
                                                        <span className="ml-2 truncate">{c.name}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )
                                })}
                            </div>
                            {repDeck && (
                                <div className="mt-4 flex flex-wrap gap-2">
                                    <Link href={`/env/${encodeURIComponent(repDeck.deckCode)}`} className="text-sm font-bold text-gray-800 border border-gray-300 rounded-lg px-4 py-2 hover:bg-gray-50">デッキ詳細を見る</Link>
                                    <Link href={`/practice?code1=${encodeURIComponent(repDeck.deckCode)}`} className="text-sm font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-4 py-2 hover:bg-blue-100">▶ このデッキで一人回し</Link>
                                </div>
                            )}
                        </section>
                    )}

                    <h2 className="text-xl font-black text-gray-900 mb-3">{decoded}デッキの採用カード・採用率</h2>
                    {CATEGORY_ORDER.filter((cat) => byCategory[cat]?.length).map((cat) => (
                        <section key={cat} className="mb-8">
                            <h2 className="text-lg font-bold text-gray-800 mb-3 flex items-center gap-2">
                                <span className="w-1.5 h-5 bg-gradient-to-b from-pink-500 to-purple-500 rounded-full"></span>
                                {CATEGORY_LABEL[cat]}
                                <span className="text-sm font-normal text-gray-400">{byCategory[cat].length}種</span>
                            </h2>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                {byCategory[cat].map((c) => {
                                    const rate = Math.round((c.adoption_count / c.total_decks) * 100)
                                    const avg = (c.total_qty / c.adoption_count).toFixed(1)
                                    return (
                                        <div key={c.card_name} className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                                            <div className="relative aspect-[63/88] bg-gray-100">
                                                <div className="absolute inset-0 flex items-center justify-center text-[10px] text-gray-400 font-bold p-1 text-center">
                                                    {c.card_name}
                                                </div>
                                                {c.image_url && (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img src={c.image_url} alt={c.card_name} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                                                )}
                                                <div className="absolute top-0 right-0 bg-pink-600/90 text-white text-[11px] font-bold px-1.5 py-0.5 rounded-bl-lg">
                                                    {rate}%
                                                </div>
                                            </div>
                                            <div className="px-2 py-1.5">
                                                <p className="text-xs font-medium text-gray-800 truncate">{c.card_name}</p>
                                                <p className="text-[11px] text-gray-400">平均 {avg}枚</p>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </section>
                    ))}

                    {/* 広告（記事下・レスポンシブ） */}
                    <div className="my-8">
                        <AdPlaceholder slot="2515406718" format="auto" />
                    </div>

                    {/* FAQ（FAQPage構造化データと対） */}
                    <section className="mt-10 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6">
                        <h2 className="text-lg font-bold text-gray-800 mb-3">{decoded}デッキ よくある質問</h2>
                        <div className="divide-y divide-gray-100">
                            {faqs.map((f, i) => (
                                <div key={i} className="py-3">
                                    <p className="text-sm font-bold text-gray-900 mb-1">Q. {f.q}</p>
                                    <p className="text-sm text-gray-600 leading-relaxed">A. {f.a}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    <div className="mt-10 rounded-2xl bg-gradient-to-br from-pink-500 to-purple-600 p-6 text-white text-center">
                        <h2 className="text-lg md:text-xl font-bold mb-2">このデッキの初手確率を計算してみる</h2>
                        <p className="text-white/85 text-sm mb-4">デッキコードを入力すれば、初手確率やサイド落ちリスクを無料でシミュレーションできます。</p>
                        <Link href="/simulator" className="inline-block bg-white text-purple-700 font-bold px-6 py-3 rounded-xl shadow-md hover:scale-105 transition-transform">
                            シミュレーターを使う（無料）
                        </Link>
                    </div>

                    <p className="mt-6 text-xs text-gray-400 text-center">
                        ※採用率は直近の大会入賞デッキを集計したものです。カード画像は公式デッキから取得しています。
                    </p>
                </div>
            </main>

            <Footer />
        </div>
    )
}
