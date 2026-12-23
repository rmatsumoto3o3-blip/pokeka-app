import { supabase } from '@/lib/supabase'
import { notFound, permanentRedirect } from 'next/navigation'
import type { Metadata } from 'next'
import PublicHeader from '@/components/PublicHeader'
import AdPlaceholder from '@/components/AdPlaceholder'
import DeckPracticeLauncher from '@/components/DeckPracticeLauncher'
import { fetchDeckData, cropImageClass } from '@/lib/deckParser'
import { getDeckDataAction } from '@/app/actions'
import { representativeCardImage } from '@/lib/archetypeCovers'

export const revalidate = 604800
export const dynamicParams = true

// event_location が "7/7 7/7ジムバトル" のように日付を重複して含む場合があるため除去
function cleanLocation(location: string | null): string {
    return (location || '').replace(/^[\d０-９]{1,2}[/／][\d０-９]{1,2}\s*/, '').trim()
}

// featured_decks（月別シート由来の公開デッキ）から取得。過去の deck_records とは分離。
// URL パラメータは deck_code（同期のたびに変わる id ではなく不変のコードで解決＝リンク切れ防止）。
async function getDeck(deckCode: string) {
    // 公開読み取りは cookie 非依存の anon クライアント(lib/supabase)を使用しISRを維持

    const { data, error } = await supabase
        .from('featured_decks')
        .select(`
            id,
            deck_code,
            event_rank,
            event_date,
            event_location,
            created_at,
            archetype_id,
            deck_archetypes (
                id,
                name,
                cover_image_url
            )
        `)
        .eq('deck_code', deckCode)
        .order('created_at', { ascending: false })
        .limit(1)

    const deck = data?.[0]
    if (error || !deck) return null

    // 公式デッキコードからカード一覧を取得（シミュレーターと同じ方式）
    let cards: Awaited<ReturnType<typeof fetchDeckData>> = []
    if (deck.deck_code) {
        try {
            const res = await getDeckDataAction(deck.deck_code) // 長期キャッシュ経由（公式サイト負荷を削減）
            if (res.success && res.data) cards = res.data
        } catch (e) {
            console.error('Failed to fetch deck card list:', e)
        }
    }

    return { ...deck, cards }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
    const { id } = await params
    const deck = await getDeck(id)
    if (!deck) return { title: 'Deck Not Found' }

    const archetype = (deck.deck_archetypes as any)?.name || 'ポケモンカード'
    const cleanLoc = cleanLocation(deck.event_location)
    const displayName = deck.event_date
        ? `${deck.event_date} ${cleanLoc} ${deck.event_rank || ''}`.replace(/\s+/g, ' ').trim()
        : archetype
    // カバーは Supabase ストレージを使わず、デッキ自身の代表カード(公式画像)を使用
    const imageUrl = representativeCardImage(deck.cards as any[])

    return {
        title: `${displayName} (${archetype}) | ポケリス`,
        description: `【ポケカ】${archetype}デッキ「${displayName}」のデッキレシピと採用カード詳細。ジムバトルやシティリーグの優勝・入賞デッキを分析。`,
        openGraph: {
            title: `${displayName} | ポケリス`,
            description: `${archetype}デッキのレシピ公開中！`,
            images: imageUrl ? [imageUrl] : [],
        }
    }
}

// 旧デッキ詳細は UUID をURLに使っていたが、現在は deck_code 基準に移行済み。
// 検索にインデックス済みの旧 /decks/{uuid} が 404 化するのを防ぎ、公開デッキ一覧へ 301 転送する。
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const deck = await getDeck(id)

    if (!deck) {
        if (UUID_RE.test(id)) permanentRedirect('/decks')
        notFound()
    }

    const archetype = (deck.deck_archetypes as any)?.name || 'Unknown'
    // カバーは Supabase ストレージを使わず、デッキ自身の代表カード(公式画像)を使用
    const imageUrl = representativeCardImage(deck.cards as any[])
    const deckUrl = deck.deck_code
        ? `https://www.pokemon-card.com/deck/confirm.html/deckID/${deck.deck_code}`
        : undefined
    const cards = deck.cards as any[]

    const cleanLoc = cleanLocation(deck.event_location)
    const displayName = deck.event_date
        ? `${deck.event_date} ${cleanLoc}`.trim()
        : (deck.deck_code || archetype)

    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": displayName,
        "image": imageUrl ? [imageUrl] : [],
        "author": { "@type": "Organization", "name": "Pokelix" },
        "publisher": {
            "@type": "Organization",
            "name": "Pokelix",
            "logo": { "@type": "ImageObject", "url": "https://www.pokelix.jp/icon.png" }
        },
        "datePublished": deck.created_at,
        "description": `${archetype}デッキの紹介。`,
        "mainEntity": {
            "@type": "ItemList",
            "name": "Deck List",
            "itemListElement": cards.map((c, i) => ({
                "@type": "ListItem",
                "position": i + 1,
                "item": { "@type": "Thing", "name": `${c.name} x${c.quantity}` }
            }))
        }
    }

    return (
        <div className="min-h-screen bg-gray-50 pb-20 font-sans">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />

            <PublicHeader />

            <main className="max-w-4xl mx-auto px-4 py-8">
                {/* Hero Section */}
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-8">
                    <div className="md:flex">
                        {/* Image */}
                        <div className="md:w-1/3 bg-gray-100 relative aspect-[4/3] md:aspect-auto">
                            {imageUrl ? (
                                <img
                                    src={imageUrl}
                                    alt={displayName}
                                    className="absolute inset-0 w-full h-full object-cover"
                                />
                            ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-4xl">⚡️</div>
                            )}
                        </div>

                        {/* Info */}
                        <div className="p-6 md:w-2/3 flex flex-col justify-center">
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700">
                                    {archetype}
                                </span>
                                {deck.event_rank && (
                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                        deck.event_rank === '優勝' ? 'bg-yellow-100 text-yellow-700' :
                                        deck.event_rank === '準優勝' ? 'bg-gray-100 text-gray-600' :
                                        'bg-blue-50 text-blue-600'
                                    }`}>
                                        {deck.event_rank === '優勝' ? '🥇' : deck.event_rank === '準優勝' ? '🥈' : '🎖️'} {deck.event_rank}
                                    </span>
                                )}
                            </div>
                            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-4 leading-tight">
                                {displayName}
                            </h1>

                            {/* デッキコード（featured は公開対象。表示・コピー可） */}
                            {deck.deck_code && (
                                <div className="flex flex-wrap items-center gap-2 mb-4 text-xs">
                                    <span className="font-bold text-gray-500">デッキコード</span>
                                    <code className="px-2 py-1 bg-gray-50 border border-gray-200 rounded font-mono text-gray-700 select-all break-all">
                                        {deck.deck_code}
                                    </code>
                                </div>
                            )}

                            <div className="flex flex-wrap gap-2">
                                {deckUrl && (
                                    <a
                                        href={deckUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm hover:bg-blue-700 transition"
                                    >
                                        公式で見る
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                                    </a>
                                )}
                                {cards.length > 0 && (
                                    <DeckPracticeLauncher cards={cards} />
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Card List */}
                {cards.length > 0 ? (
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                        <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                            <span className="w-1.5 h-6 bg-blue-500 rounded-full"></span>
                            デッキリスト ({cards.reduce((acc, c) => acc + c.quantity, 0)}枚)
                        </h2>
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                            {cards.map((card, i) => (
                                <div key={i} className="relative aspect-[2/3] group">
                                    {card.imageUrl ? (
                                        <img
                                            src={card.imageUrl}
                                            alt={card.name}
                                            className={`w-full h-full rounded shadow-sm group-hover:shadow-md transition ${cropImageClass(card) || 'object-cover'}`}
                                            loading="lazy"
                                        />
                                    ) : (
                                        <div className="w-full h-full bg-gray-100 rounded flex items-center justify-center text-xs text-center p-1 text-gray-400">
                                            {card.name}
                                        </div>
                                    )}
                                    <div className="absolute bottom-1 right-1 bg-black/70 text-white text-xs font-bold px-1.5 py-0.5 rounded backdrop-blur-sm">
                                        x{card.quantity}
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="mt-8 pt-8 border-t border-gray-100">
                            <h3 className="text-sm font-bold text-gray-500 mb-3">テキスト形式</h3>
                            <div className="bg-gray-50 p-4 rounded-lg text-sm text-gray-600 font-mono leading-relaxed whitespace-pre-wrap select-all">
                                {cards.map((c) => `${c.quantity} ${c.name}`).join('\n')}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-8 text-center bg-white rounded-2xl border border-dashed border-gray-300">
                        <p className="text-gray-500">カードリストを取得できませんでした。</p>
                        {deck.deck_code && (
                            <a
                                href={`https://www.pokemon-card.com/deck/confirm.html/deckID/${deck.deck_code}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-3 inline-block text-blue-500 hover:underline text-sm"
                            >
                                公式ページで確認する →
                            </a>
                        )}
                    </div>
                )}

                {/* 広告（記事下・レスポンシブ） */}
                <div className="mt-8">
                    <AdPlaceholder slot="2515406718" format="auto" />
                </div>
            </main>
        </div>
    )
}
