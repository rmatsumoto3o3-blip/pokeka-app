import type { Metadata } from 'next'
import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import AdPlaceholder from '@/components/AdPlaceholder'
import { loadEventsDB, loadDeckIndex, loadArchetypeMapDB } from '@/lib/cityStore'
import { monthOf, buildDistributionFromReps } from '@/lib/city'

// 環境メタ推移。シティリーグ入賞デッキの使用率を月ごとに集計し、上位アーキタイプの推移を可視化。
// 既存のキャッシュ済みデータ（events / repMap / archMap）のみを使用し、サーバーで静的SVGを生成する（新規egressなし）。
export const revalidate = 43200

const URL = 'https://www.pokelix.jp/city/trend'
export const metadata: Metadata = {
    title: 'ポケカ 環境メタ推移｜シティリーグ使用率の月別グラフ',
    description: 'ポケモンカード シティリーグ入賞デッキの使用率を月ごとに集計し、上位アーキタイプの推移をグラフ化。新弾・環境変化でどのデッキが伸び、どれが落ちたかが一目でわかります。',
    keywords: ['ポケカ 環境 推移', 'ポケカ メタ 変化', 'シティリーグ 使用率 推移', 'ポケカ 環境 グラフ', 'ポケカ Tier 推移'],
    alternates: { canonical: URL },
    openGraph: { title: 'ポケカ 環境メタ推移｜シティリーグ使用率の月別グラフ', description: 'シティリーグ使用率の月別推移。上位デッキの伸び・落ちを可視化。', url: URL, siteName: 'PokéLix（ポケリス）', type: 'website', locale: 'ja_JP' },
    robots: { index: true, follow: true },
}

const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d']
const fmtMonth = (m: string) => `${m.slice(0, 4).slice(2)}/${m.slice(4, 6)}` // "202609" -> "26/09"

export default async function CityTrendPage() {
    const events = (await loadEventsDB()).filter(e => e.league === 'オープン')
    const archMap = await loadArchetypeMapDB()
    const repMap = (await loadDeckIndex()).reps

    const months = [...new Set(events.map(e => monthOf(e.date)))].sort() // 昇順（時系列）
    const overall = buildDistributionFromReps(events, repMap, archMap)
    const topArch = overall.list.slice(0, 8).map(d => d.name)

    // 月ごとの使用率（rate = その月の入賞デッキに占める割合%）
    const perMonth = months.map(m => {
        const evs = events.filter(e => monthOf(e.date) === m)
        const d = buildDistributionFromReps(evs, repMap, archMap)
        const share: Record<string, number> = {}
        d.list.forEach(r => { share[r.name] = r.rate })
        return { month: m, resolved: d.resolved, share }
    })

    const series = topArch.map((name, i) => ({
        name,
        color: COLORS[i % COLORS.length],
        points: perMonth.map(pm => ({ month: pm.month, value: pm.share[name] || 0 })),
        latest: perMonth.length ? (perMonth[perMonth.length - 1].share[name] || 0) : 0,
    }))

    // チャート寸法
    const W = 800, H = 380, ml = 44, mr = 16, mt = 16, mb = 40
    const innerW = W - ml - mr, innerH = H - mt - mb
    const n = months.length
    const xAt = (i: number) => n <= 1 ? ml + innerW / 2 : ml + (i / (n - 1)) * innerW
    const rawMax = Math.max(10, ...series.flatMap(s => s.points.map(p => p.value)))
    const yMax = Math.ceil(rawMax / 5) * 5
    const yAt = (v: number) => mt + innerH - (v / yMax) * innerH
    const yTicks = Array.from({ length: yMax / 5 + 1 }, (_, i) => i * 5)

    const hasData = n > 0 && overall.resolved > 0

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            { '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'PokéLix', item: 'https://www.pokelix.jp/' },
                { '@type': 'ListItem', position: 2, name: 'シティリーグ結果', item: 'https://www.pokelix.jp/city' },
                { '@type': 'ListItem', position: 3, name: '環境メタ推移', item: URL },
            ] },
            { '@type': 'Dataset', name: 'ポケカ シティリーグ 使用率 月別推移', description: 'シティリーグ入賞デッキの使用率をアーキタイプ別・月別に集計したデータ。', inLanguage: 'ja', url: URL },
        ],
    }

    return (
        <div className="min-h-screen bg-slate-50 text-gray-900">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
            <PublicHeader />
            <div className="max-w-4xl mx-auto px-4 py-6">
                <div className="mb-4">
                    <div className="text-xs text-gray-400 mb-1"><Link href="/city" className="hover:underline">シティリーグ結果</Link> ／ 環境メタ推移</div>
                    <h1 className="text-2xl font-black text-gray-900">ポケカ 環境メタ推移</h1>
                    <p className="mt-1 text-sm text-gray-600 leading-relaxed">
                        シティリーグ入賞デッキの<strong>使用率を月ごとに集計</strong>し、上位アーキタイプの推移をグラフ化しています。
                        新弾や環境変化で、どのデッキが伸び・どれが落ちているかが一目でわかります。
                    </p>
                </div>

                {/* 広告（リーダーボード） */}
                <div className="mb-5">
                    <AdPlaceholder slot="5651129539" format="leaderboard" className="mx-auto" />
                </div>

                {!hasData ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-white py-20 text-center text-gray-400">
                        表示できるデータがまだありません。
                    </div>
                ) : (
                    <>
                        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                            <div className="overflow-x-auto">
                                <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="アーキタイプ別 使用率の月別推移" className="w-full min-w-[520px]">
                                    {/* Y軸グリッド＋ラベル */}
                                    {yTicks.map(t => (
                                        <g key={t}>
                                            <line x1={ml} y1={yAt(t)} x2={W - mr} y2={yAt(t)} stroke="#eef2f7" strokeWidth={1} />
                                            <text x={ml - 8} y={yAt(t) + 4} textAnchor="end" fontSize={11} fill="#94a3b8">{t}%</text>
                                        </g>
                                    ))}
                                    {/* X軸ラベル（月） */}
                                    {months.map((m, i) => (
                                        <text key={m} x={xAt(i)} y={H - mb + 20} textAnchor="middle" fontSize={11} fill="#64748b">{fmtMonth(m)}</text>
                                    ))}
                                    {/* 系列 */}
                                    {series.map(s => (
                                        <g key={s.name}>
                                            {n > 1 && (
                                                <polyline
                                                    fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round"
                                                    points={s.points.map((p, i) => `${xAt(i)},${yAt(p.value)}`).join(' ')}
                                                />
                                            )}
                                            {s.points.map((p, i) => (
                                                <circle key={i} cx={xAt(i)} cy={yAt(p.value)} r={3} fill={s.color} />
                                            ))}
                                        </g>
                                    ))}
                                </svg>
                            </div>

                            {/* 凡例（最新月の使用率つき） */}
                            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5">
                                {series.map(s => (
                                    <div key={s.name} className="flex items-center gap-1.5 text-xs text-gray-700 min-w-0">
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                                        <span className="truncate">{s.name}</span>
                                        <span className="ml-auto shrink-0 font-bold tabular-nums text-gray-900">{s.latest.toFixed(1)}%</span>
                                    </div>
                                ))}
                            </div>
                            <p className="mt-3 text-[11px] text-gray-400">※各月のオープン入賞デッキに占める使用率（重複デッキコードは1回）。凡例の数値は最新月の使用率。</p>
                        </div>

                        {/* データテーブル（アクセシビリティ＆SEO） */}
                        <div className="mt-6 overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
                            <table className="w-full min-w-[520px] text-sm">
                                <thead>
                                    <tr className="border-b border-gray-100 bg-gray-50 text-gray-600">
                                        <th className="px-3 py-2.5 text-left font-bold">デッキ</th>
                                        {months.map(m => (
                                            <th key={m} className="px-3 py-2.5 text-right font-bold">{fmtMonth(m)}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {series.map(s => (
                                        <tr key={s.name} className="border-b border-gray-50 last:border-0">
                                            <td className="px-3 py-2.5">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                                                    <span className="text-gray-900">{s.name}</span>
                                                </span>
                                            </td>
                                            {s.points.map((p, i) => (
                                                <td key={i} className="px-3 py-2.5 text-right tabular-nums text-gray-700">{p.value ? `${p.value.toFixed(1)}%` : '—'}</td>
                                            ))}
                                        </tr>
                                    ))}
                                    <tr className="bg-gray-50/60 text-gray-500">
                                        <td className="px-3 py-2 text-left text-xs">集計デッキ数</td>
                                        {perMonth.map((pm, i) => (
                                            <td key={i} className="px-3 py-2 text-right text-xs tabular-nums">{pm.resolved}</td>
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                            <Link href="/city" className="rounded-lg border border-blue-300 bg-white px-3.5 py-2 text-sm font-bold text-blue-700 hover:bg-blue-50">🏆 シティリーグ結果</Link>
                            <Link href="/city/archetypes" className="rounded-lg border border-indigo-300 bg-white px-3.5 py-2 text-sm font-bold text-indigo-700 hover:bg-indigo-50">📊 デッキ別 採用率</Link>
                        </div>
                    </>
                )}

                {/* 広告（記事下・レスポンシブ） */}
                <div className="mt-8">
                    <AdPlaceholder slot="2515406718" format="auto" />
                </div>

                <p className="mt-6 text-[11px] text-gray-400">
                    ※アーキタイプ分類はシティリーグ結果と同じ基準（入賞デッキの代表カード）。上位8アーキタイプを表示しています。
                </p>
            </div>
        </div>
    )
}
