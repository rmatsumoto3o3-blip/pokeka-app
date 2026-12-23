import { Suspense } from 'react'
import type { Metadata } from 'next'
import PublicHeader from '@/components/PublicHeader'
import Footer from '@/components/Footer'
import AdPlaceholder from '@/components/AdPlaceholder'
import RelatedTools from '@/components/RelatedTools'
import PrizeCheckClient from '@/components/PrizeCheckClient'

// 静的ISR。インタラクティブな計算は PrizeCheckClient（client）が担い、
// 見出し・解説・FAQは静的生成される（Vercel 関数負荷・egress 増なし）。
export const revalidate = 86400

const URL = 'https://www.pokelix.jp/prize-check'
export const metadata: Metadata = {
    title: 'ポケカ サイド落ち確率計算機｜デッキコードで一発計算',
    description: 'ポケモンカードのデッキコードを入力するだけで、各カードがサイド（プライズ）に落ちる確率を超幾何分布で厳密計算。1枚挿し・2枚採用のサイド落ちリスクを可視化し、デッキ構築の判断に役立ちます。',
    keywords: ['ポケカ サイド落ち 確率', 'ポケカ サイド落ち 計算', 'プライズ 確率', 'ポケカ サイド落ち', 'ポケモンカード サイド落ち', 'サイド落ち 計算機'],
    alternates: { canonical: URL },
    openGraph: {
        title: 'ポケカ サイド落ち確率計算機', description: 'デッキコードから各カードのサイド落ち確率を超幾何分布で厳密計算。',
        url: URL, siteName: 'PokéLix（ポケリス）', type: 'website', locale: 'ja_JP',
    },
    robots: { index: true, follow: true },
}

const faqs = [
    { q: '1枚しか入れていないカードがサイド落ちする確率は？', a: '60枚デッキで1枚採用のカードは、約10%（6/60）の確率でサイドに落ちます。2枚採用なら「少なくとも1枚が落ちる」確率は約19%、2枚とも落ちる確率は約0.8%まで下がります。' },
    { q: 'どうやって計算していますか？', a: '超幾何分布を用いた厳密計算です。デッキ枚数・そのカードの採用枚数・サイド6枚から、少なくとも1枚がサイドに置かれる確率を数式で算出しています（乱数シミュレーションではありません）。' },
    { q: 'デッキコードはどこで手に入りますか？', a: 'ポケモンカード公式サイトのデッキ作成機能で発行される20文字のコードです。構築したデッキのコードをそのまま貼り付けてください。' },
]

export default function PrizeCheckPage() {
    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'PokéLix', item: 'https://www.pokelix.jp/' },
                    { '@type': 'ListItem', position: 2, name: 'サイド落ち確率計算機', item: URL },
                ],
            },
            {
                '@type': 'WebApplication',
                name: 'ポケカ サイド落ち確率計算機',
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
                        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">ポケカ サイド落ち確率計算機</h1>
                        <p className="mt-2 text-sm md:text-base text-gray-600 leading-relaxed">
                            デッキコードを入力すると、各カードが<strong>サイド（プライズ）に落ちる確率</strong>を
                            <strong>超幾何分布で厳密計算</strong>します。60枚から6枚がサイドに置かれる前提で、
                            「このカードがサイド落ちするとどれくらい痛いか」を事前に把握できます。
                        </p>
                    </div>

                    {/* 広告（リーダーボード） */}
                    <div className="mb-5">
                        <AdPlaceholder slot="5651129539" format="leaderboard" className="mx-auto" />
                    </div>

                    <Suspense fallback={<div className="min-h-[200px]" aria-hidden="true" />}>
                        <PrizeCheckClient />
                    </Suspense>

                    {/* 解説（SEO本文） */}
                    <section className="mt-10 space-y-3 text-sm leading-relaxed text-gray-600">
                        <h2 className="text-base font-bold text-gray-900">サイド落ち（プライズ落ち）とは</h2>
                        <p>
                            ポケモンカードゲームでは、対戦開始時に山札から<strong>6枚をサイド（プライズ）</strong>として裏向きに置きます。
                            このときデッキのキーカードがサイドに埋まってしまうことを「サイド落ち」と呼びます。
                            1枚しか採用していないカード（1枚挿し）は、約<strong>10%</strong>の確率でサイド落ちします。
                        </p>
                        <p>
                            本ツールは<strong>超幾何分布</strong>で、各カードがサイドに落ちる確率を厳密に計算します。
                            「このカードは1枚挿しで大丈夫か」「2枚に増やすとサイド落ちのリスクはどれだけ下がるか」といった
                            デッキ構築の判断に役立ちます。計算はすべてブラウザ内で行われます。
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

                <RelatedTools exclude="/prize-check" />
            </main>

            <Footer />
        </div>
    )
}
