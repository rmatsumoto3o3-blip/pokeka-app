'use client'

import { useState, useCallback, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { getDeckDataAction } from '@/app/actions'
import type { CardData } from '@/lib/deckParser'

const PRIZES = 6

// C(n, 6)。6枚引きの比に使うため /720 は約分され不要（分子分母で相殺）。n<6 は 0。
function choose6(n: number): number {
    if (n < PRIZES) return 0
    return n * (n - 1) * (n - 2) * (n - 3) * (n - 4) * (n - 5)
}

type Row = {
    name: string
    imageUrl: string
    quantity: number
    pAtLeastOne: number // サイドに1枚以上落ちる確率
    expected: number     // サイドに落ちる期待枚数
}

export default function PrizeCheckClient() {
    const searchParams = useSearchParams()
    const [code, setCode] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [rows, setRows] = useState<Row[] | null>(null)
    const [total, setTotal] = useState(0)

    const compute = useCallback(async (deckCode: string) => {
        const c = deckCode.trim()
        if (!c) return
        setLoading(true)
        setError(null)
        setRows(null)
        try {
            const res = await getDeckDataAction(c)
            if (!res.success || !res.data || res.data.length === 0) {
                setError(res.error || 'デッキを読み込めませんでした。デッキコードをご確認ください。')
                return
            }
            const cards = res.data as CardData[]
            const t = cards.reduce((s, x) => s + (x.quantity || 0), 0)
            setTotal(t)
            const denom = choose6(t)
            const next: Row[] = cards.map((x) => {
                const k = x.quantity || 0
                const pNone = denom > 0 ? choose6(t - k) / denom : 0
                const pAtLeastOne = Math.min(1, Math.max(0, 1 - pNone))
                const expected = t > 0 ? (PRIZES * k) / t : 0
                return { name: x.name, imageUrl: x.imageUrl, quantity: k, pAtLeastOne, expected }
            })
            // サイド落ちしやすい順（少数採用カードが上位に来る）
            next.sort((a, b) => a.quantity - b.quantity || b.pAtLeastOne - a.pAtLeastOne)
            setRows(next)
        } catch (e) {
            setError((e as Error).message || '計算中にエラーが発生しました。')
        } finally {
            setLoading(false)
        }
    }, [])

    // ?code= で初期計算（共有リンク対応）
    useEffect(() => {
        const q = searchParams.get('code')
        if (q) {
            setCode(q)
            compute(q)
        }
    }, [searchParams, compute])

    const onSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        compute(code)
    }

    const pct = (p: number) => `${(p * 100).toFixed(1)}%`

    return (
        <div>
            <form onSubmit={onSubmit} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-5">
                <label htmlFor="deckcode" className="block text-sm font-bold text-gray-800 mb-1.5">デッキコード</label>
                <div className="flex gap-2">
                    <input
                        id="deckcode"
                        type="text"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="例）xxxxxx-xxxxxx-xxxxxx"
                        className="flex-1 min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                        autoComplete="off"
                    />
                    <button
                        type="submit"
                        disabled={loading || !code.trim()}
                        className="shrink-0 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                        {loading ? '計算中…' : '計算する'}
                    </button>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                    公式サイトのデッキ作成で発行される20文字のデッキコードを入力してください。
                </p>
            </form>

            {error && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
            )}

            {rows && (
                <div className="mt-6">
                    <div className="mb-3 flex items-baseline justify-between">
                        <h2 className="text-lg font-bold text-gray-900">サイド落ち確率</h2>
                        <span className="text-xs text-gray-500">デッキ{total}枚 / サイド{PRIZES}枚</span>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
                        <table className="w-full min-w-[460px] text-sm">
                            <thead>
                                <tr className="border-b border-gray-100 bg-gray-50 text-gray-600">
                                    <th className="px-3 py-2.5 text-left font-bold">カード</th>
                                    <th className="px-3 py-2.5 text-right font-bold">採用</th>
                                    <th className="px-3 py-2.5 text-right font-bold">1枚以上落ちる</th>
                                    <th className="px-3 py-2.5 text-right font-bold">期待枚数</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r, i) => (
                                    <tr key={r.name + i} className="border-b border-gray-50 last:border-0">
                                        <td className="px-3 py-2.5">
                                            <div className="flex items-center gap-2">
                                                {r.imageUrl ? (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img src={r.imageUrl} alt={r.name} className="h-10 w-[29px] shrink-0 rounded object-cover" loading="lazy" />
                                                ) : (
                                                    <span className="h-10 w-[29px] shrink-0 rounded bg-gray-100" />
                                                )}
                                                <span className="text-gray-900">{r.name}</span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{r.quantity}</td>
                                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-gray-900">{pct(r.pAtLeastOne)}</td>
                                        <td className="px-3 py-2.5 text-right tabular-nums text-gray-600">{r.expected.toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <p className="mt-3 text-xs text-gray-500">
                        ※「1枚以上落ちる」は、そのカードの採用枚数のうち<strong>少なくとも1枚がサイドに置かれる確率</strong>。
                        「期待枚数」は平均してサイドに落ちる枚数（採用枚数 × 6 ÷ デッキ枚数）です。
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                        <Link href={`/practice?code1=${encodeURIComponent(code.trim())}`} className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-2 text-sm font-bold text-blue-700 hover:bg-blue-100">▶ このデッキで一人回し</Link>
                        <Link href={`/simulator?code=${encodeURIComponent(code.trim())}`} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-800 hover:bg-gray-50">初手確率シミュで見る</Link>
                    </div>
                </div>
            )}
        </div>
    )
}
