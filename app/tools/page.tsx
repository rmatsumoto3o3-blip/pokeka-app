import type { Metadata } from 'next'
import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import Footer from '@/components/Footer'
import AdPlaceholder from '@/components/AdPlaceholder'

// ポケカの無料ツールまとめハブ。全ツールへの内部リンクを集約し、SEOの受け皿にする。
// 静的ISR（revalidate 1d）・既存ページへのリンクのみで新規egressなし。
export const revalidate = 86400

const URL = 'https://www.pokelix.jp/tools'
export const metadata: Metadata = {
    title: 'ポケカ 無料ツールまとめ｜デッキ構築・確率計算・環境分析',
    description: 'PokéLixのポケモンカード無料ツールを一覧でまとめました。デッキ編集・初手/サイド落ち確率計算・一人回し練習・環境メタ分析まで、目的別にすべて無料・ログイン不要で使えます。',
    keywords: ['ポケカ ツール', 'ポケカ 無料ツール', 'ポケカ ツール まとめ', 'ポケモンカード ツール', 'ポケカ デッキ ツール', 'ポケカ 確率 計算'],
    alternates: { canonical: URL },
    openGraph: {
        title: 'ポケカ 無料ツールまとめ', description: 'デッキ構築・確率計算・環境分析まで、目的別にすべて無料。',
        url: URL, siteName: 'PokéLix（ポケリス）', type: 'website', locale: 'ja_JP',
    },
    robots: { index: true, follow: true },
}

type Tool = { href: string; emoji: string; title: string; desc: string; when: string }
type Group = { key: string; label: string; accent: string; tools: Tool[] }

const GROUPS: Group[] = [
    {
        key: 'build', label: 'デッキ構築・調整', accent: 'bg-blue-500',
        tools: [
            { href: '/deck-edit', emoji: '🛠️', title: 'デッキ編集ツール', desc: 'デッキコードを読み込み、枚数の増減・入れ替えをしながら初手/サイド落ち確率と構成バランスをその場で確認。', when: 'こんな時に：構築を少しずつ詰めたい・採用枚数を迷っている' },
            { href: '/practice', emoji: '🎴', title: '一人回し練習', desc: '組んだデッキを実戦形式でひたすら回し、事故率や理想的な展開を体で確かめられます。', when: 'こんな時に：回してみて事故らないか確かめたい' },
        ],
    },
    {
        key: 'prob', label: '確率・計算', accent: 'bg-violet-500',
        tools: [
            { href: '/simulator', emoji: '🔢', title: '初手確率シミュレーター', desc: '初手にキーカードを引ける確率やサイド落ちを10万回シミュレーションして数値化します。', when: 'こんな時に：この構築の初動安定度を知りたい' },
            { href: '/prize-check', emoji: '🎯', title: 'サイド落ち確率計算機', desc: 'デッキコードから各カードがサイドに落ちる確率を超幾何分布で厳密計算します。', when: 'こんな時に：1枚挿しのサイド落ちリスクを見たい' },
            { href: '/global-simulator', emoji: '🌐', title: 'グローバルシミュ', desc: '条件を指定して初手・サイド落ちの確率を汎用的にシミュレーションできます。', when: 'こんな時に：枚数だけで手早く確率を出したい' },
            { href: '/practice/prize-trainer', emoji: '👁️', title: 'サイド推論トレーナー', desc: '見えている情報からサイドに落ちているカードを推理する練習ができます。', when: 'こんな時に：対戦中のサイド読み精度を上げたい' },
        ],
    },
    {
        key: 'meta', label: '環境分析', accent: 'bg-emerald-500',
        tools: [
            { href: '/city/trend', emoji: '📈', title: '環境メタ推移グラフ', desc: 'シティリーグ入賞デッキの使用率を月ごとに集計し、上位アーキタイプの推移を可視化。', when: 'こんな時に：どのデッキが伸び・落ちているか知りたい' },
            { href: '/city/archetypes', emoji: '📊', title: '採用率ランキング', desc: '環境デッキの使用率と、各デッキの採用カード・採用率を集計しています。', when: 'こんな時に：流行デッキの中身・定番カードを知りたい' },
            { href: '/env', emoji: '🏆', title: '環境・優勝デッキ一覧', desc: '大会入賞デッキのレシピとデッキコードをまとめて確認できます。', when: 'こんな時に：強いデッキのレシピをそのまま使いたい' },
            { href: '/city', emoji: '🗾', title: 'シティリーグ結果', desc: '最新のシティリーグ入賞デッキを日付・店舗・都道府県別に確認できます。', when: 'こんな時に：直近の大会結果を追いたい' },
            { href: '/overseas', emoji: '🌏', title: '海外環境', desc: '海外（Limitless由来）の環境デッキ・メタ情報をまとめています。', when: 'こんな時に：世界大会・海外のメタを知りたい' },
        ],
    },
    {
        key: 'etc', label: 'その他', accent: 'bg-amber-500',
        tools: [
            { href: '/kids', emoji: '🧮', title: 'ポケカで算数', desc: 'ポケモンカードを題材に、楽しく算数の計算練習ができるキッズ向けツールです。', when: 'こんな時に：お子さんと遊びながら計算練習したい' },
        ],
    },
]

const ALL = GROUPS.flatMap(g => g.tools)

export default function ToolsPage() {
    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'PokéLix', item: 'https://www.pokelix.jp/' },
                    { '@type': 'ListItem', position: 2, name: 'ツール一覧', item: URL },
                ],
            },
            {
                '@type': 'CollectionPage',
                name: 'ポケカ 無料ツールまとめ',
                url: URL,
                inLanguage: 'ja',
                mainEntity: {
                    '@type': 'ItemList',
                    itemListElement: ALL.map((t, i) => ({
                        '@type': 'ListItem', position: i + 1, name: t.title, url: `https://www.pokelix.jp${t.href}`,
                    })),
                },
            },
        ],
    }

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
            <PublicHeader />

            <main className="flex-grow pb-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-4xl mx-auto pt-6">
                    <div className="mb-5">
                        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">ポケカ 無料ツールまとめ</h1>
                        <p className="mt-2 text-sm md:text-base text-gray-600 leading-relaxed">
                            PokéLix の<strong>ポケモンカード無料ツール</strong>を目的別にまとめました。
                            デッキ構築・確率計算・環境分析まで、<strong>すべて無料・ログイン不要</strong>で使えます。
                        </p>
                    </div>

                    {/* 広告（リーダーボード） */}
                    <div className="mb-6">
                        <AdPlaceholder slot="5651129539" format="leaderboard" className="mx-auto" />
                    </div>

                    <div className="space-y-8">
                        {GROUPS.map(g => (
                            <section key={g.key}>
                                <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-900">
                                    <span className={`w-1.5 h-5 rounded-full ${g.accent}`} />{g.label}
                                </h2>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {g.tools.map(t => (
                                        <Link
                                            key={t.href}
                                            href={t.href}
                                            className="flex flex-col gap-1.5 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow-md"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <span className="text-2xl leading-none">{t.emoji}</span>
                                                <span className="font-bold text-gray-900">{t.title}</span>
                                            </div>
                                            <p className="text-xs leading-relaxed text-gray-600">{t.desc}</p>
                                            <p className="mt-0.5 text-[11px] font-semibold text-blue-600">{t.when}</p>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>

                    {/* 解説（SEO本文） */}
                    <section className="mt-10 space-y-3 text-sm leading-relaxed text-gray-600">
                        <h2 className="text-base font-bold text-gray-900">PokéLix のツールについて</h2>
                        <p>
                            PokéLix（ポケリス）は、実際の大会データをもとにした<strong>ポケモンカードの無料ツール・攻略サイト</strong>です。
                            デッキを組む段階（<Link href="/deck-edit" className="text-blue-600 hover:underline">デッキ編集</Link>・
                            <Link href="/practice" className="text-blue-600 hover:underline">一人回し</Link>）から、
                            確率でチェックする段階（<Link href="/simulator" className="text-blue-600 hover:underline">初手確率シミュ</Link>・
                            <Link href="/prize-check" className="text-blue-600 hover:underline">サイド落ち計算</Link>）、
                            環境を把握する段階（<Link href="/city/trend" className="text-blue-600 hover:underline">環境メタ推移</Link>・
                            <Link href="/city/archetypes" className="text-blue-600 hover:underline">採用率ランキング</Link>）まで、
                            目的に合わせて使い分けられます。すべて無料・ログイン不要です。
                        </p>
                    </section>

                    {/* 広告（記事下・レスポンシブ） */}
                    <div className="mt-8">
                        <AdPlaceholder slot="2515406718" format="auto" />
                    </div>
                </div>
            </main>

            <Footer />
        </div>
    )
}
