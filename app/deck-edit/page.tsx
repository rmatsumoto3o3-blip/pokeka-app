import { Suspense } from 'react'
import type { Metadata } from 'next'
import PublicHeader from '@/components/PublicHeader'
import Footer from '@/components/Footer'
import AdPlaceholder from '@/components/AdPlaceholder'
import RelatedTools from '@/components/RelatedTools'
import DeckEditClient from '@/components/DeckEditClient'

// 静的ISR。編集・確率計算・保存はすべて DeckEditClient（client）が担い、
// デッキ展開は既存のキャッシュ済みアクションを流用（Vercel 関数負荷・egress 増なし）。
export const revalidate = 86400

const URL = 'https://www.pokelix.jp/deck-edit'
export const metadata: Metadata = {
    title: 'ポケカ デッキ編集ツール｜コードを読み込んで枚数調整・確率チェック',
    description: 'ポケモンカードのデッキコードを読み込んで、枚数の増減やカードの入れ替えをしながら、初手に引ける確率・サイド落ち確率・構成バランスをその場で確認。編集したデッキはブラウザに保存・書き出しできます。',
    keywords: ['ポケカ デッキ 編集', 'ポケカ デッキ 作成', 'デッキコード 編集', 'ポケカ デッキ 調整', 'ポケモンカード デッキビルダー', 'ポケカ 構築'],
    alternates: { canonical: URL },
    openGraph: {
        title: 'ポケカ デッキ編集ツール', description: 'デッキコードを読み込んで枚数調整・確率チェック・保存。',
        url: URL, siteName: 'PokéLix（ポケリス）', type: 'website', locale: 'ja_JP',
    },
    robots: { index: true, follow: true },
}

const faqs = [
    { q: 'カードを一から検索して追加できますか？', a: '本ツールは「読み込んだデッキコードのカードを調整する」編集方式です。既存のデッキコードを読み込み、枚数の増減・不要カードの削除で構築を詰めていく使い方に向いています。全カードの検索追加には対応していません。' },
    { q: '編集したデッキは保存されますか？', a: 'お使いの端末のブラウザ内（localStorage）に保存されます。別の端末やブラウザには共有されません。デッキリストはテキストとして書き出し（コピー）もできます。' },
    { q: '初手に引ける確率はどう計算していますか？', a: '超幾何分布による厳密計算です。現在のデッキ合計枚数・そのカードの採用枚数から、最初の手札7枚に少なくとも1枚含まれる確率、サイド6枚に少なくとも1枚落ちる確率を算出しています。' },
]

export default function DeckEditPage() {
    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'PokéLix', item: 'https://www.pokelix.jp/' },
                    { '@type': 'ListItem', position: 2, name: 'デッキ編集ツール', item: URL },
                ],
            },
            {
                '@type': 'WebApplication',
                name: 'ポケカ デッキ編集ツール',
                applicationCategory: 'GameApplication',
                operatingSystem: 'Web',
                url: URL,
                offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
                inLanguage: 'ja',
            },
            {
                '@type': 'FAQPage',
                mainEntity: faqs.map(f => ({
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
                <div className="max-w-3xl mx-auto">
                    <div className="mb-5">
                        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">ポケカ デッキ編集ツール</h1>
                        <p className="mt-2 text-sm md:text-base text-gray-600 leading-relaxed">
                            デッキコードを読み込んで、<strong>枚数の増減やカードの入れ替え</strong>をしながら、
                            <strong>初手に引ける確率・サイド落ち確率・構成バランス</strong>をその場で確認できます。
                            調整したデッキはブラウザに保存、デッキリストの書き出しも可能です。
                        </p>
                    </div>

                    {/* 広告（リーダーボード） */}
                    <div className="mb-5">
                        <AdPlaceholder slot="5651129539" format="leaderboard" className="mx-auto" />
                    </div>

                    <Suspense fallback={<div className="min-h-[200px]" aria-hidden="true" />}>
                        <DeckEditClient />
                    </Suspense>

                    {/* 解説（SEO本文） */}
                    <section className="mt-10 space-y-3 text-sm leading-relaxed text-gray-600">
                        <h2 className="text-base font-bold text-gray-900">デッキコードから調整する「編集方式」</h2>
                        <p>
                            本ツールは、ポケモンカード公式の<strong>デッキコードを読み込み</strong>、そこに入っているカードの
                            <strong>枚数を増減・削除</strong>して構築を詰めていく編集方式です。たたき台のデッキコードを用意すれば、
                            全カードを一から検索しなくても、採用枚数の調整やサイド落ち・初手確率の確認を素早く行えます。
                        </p>
                        <p>
                            合計が<strong>60枚</strong>になっているか、ポケモン・トレーナーズ・エネルギーのバランスはどうか、
                            1枚挿しのカードのサイド落ちリスクはどれくらいか——これらを見ながら調整し、
                            気に入った構築はこの端末に保存できます。計算はすべてブラウザ内で行われます。
                        </p>

                        <h2 className="text-base font-bold text-gray-900 pt-2">よくある質問</h2>
                        <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-white px-4">
                            {faqs.map((f, i) => (
                                <div key={i} className="py-3">
                                    <p className="font-bold text-gray-900 mb-1">Q. {f.q}</p>
                                    <p className="text-gray-600">A. {f.a}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* 広告（記事下・レスポンシブ） */}
                    <div className="mt-8">
                        <AdPlaceholder slot="2515406718" format="auto" />
                    </div>
                </div>

                <RelatedTools exclude="/deck-edit" />
            </main>

            <Footer />
        </div>
    )
}
