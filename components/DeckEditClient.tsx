'use client'

import { useState, useCallback, useEffect, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { getDeckDataAction } from '@/app/actions'
import type { CardData } from '@/lib/deckParser'

const STORAGE_KEY = 'pokelix_deckedit_v1'
const MAX_SAVES = 12

type SavedDeck = { id: string; name: string; code: string; cards: EditCard[]; savedAt: number }
type EditCard = Pick<CardData, 'name' | 'imageUrl' | 'quantity' | 'supertype' | 'subtypes'>

// 超幾何：N枚中 k枚の対象が、draw枚引いたときに1枚以上含まれる確率。
function pAtLeastOne(N: number, k: number, draw: number): number {
    if (k <= 0 || N <= 0 || draw <= 0) return 0
    if (N - k < draw) return 1
    let p = 1
    for (let i = 0; i < draw; i++) p *= (N - k - i) / (N - i)
    return 1 - p
}

const bucketOf = (c: EditCard): 'pokemon' | 'trainer' | 'energy' => {
    if (c.supertype === 'Pokémon') return 'pokemon'
    if (c.supertype === 'Energy') return 'energy'
    return 'trainer'
}
const subLabel = (c: EditCard): string => {
    if (c.supertype === 'Pokémon') return 'ポケモン'
    if (c.supertype === 'Energy') return 'エネルギー'
    const s = c.subtypes?.[0]
    if (s === 'Item') return 'グッズ'
    if (s === 'Supporter') return 'サポート'
    if (s === 'Stadium') return 'スタジアム'
    if (s === 'Pokémon Tool') return 'どうぐ'
    return 'トレーナーズ'
}

export default function DeckEditClient() {
    const searchParams = useSearchParams()
    const [code, setCode] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [cards, setCards] = useState<EditCard[] | null>(null)
    const [saves, setSaves] = useState<SavedDeck[]>([])
    const [saveName, setSaveName] = useState('')
    const [copied, setCopied] = useState(false)

    // localStorage 読み込み
    useEffect(() => {
        try {
            const raw = localStorage.getItem(STORAGE_KEY)
            if (raw) setSaves(JSON.parse(raw))
        } catch { /* ignore */ }
    }, [])
    const persist = useCallback((next: SavedDeck[]) => {
        setSaves(next)
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
    }, [])

    const importCode = useCallback(async (deckCode: string) => {
        const c = deckCode.trim()
        if (!c) return
        setLoading(true); setError(null); setCards(null)
        try {
            const res = await getDeckDataAction(c)
            if (!res.success || !res.data || res.data.length === 0) {
                setError(res.error || 'デッキを読み込めませんでした。デッキコードをご確認ください。')
                return
            }
            setCards(res.data.map(x => ({ name: x.name, imageUrl: x.imageUrl, quantity: x.quantity || 0, supertype: x.supertype, subtypes: x.subtypes })))
        } catch (e) {
            setError((e as Error).message || '読み込み中にエラーが発生しました。')
        } finally {
            setLoading(false)
        }
    }, [])

    // ?code= で自動読込
    useEffect(() => {
        const q = searchParams.get('code')
        if (q) { setCode(q); importCode(q) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const setQty = (idx: number, q: number) => {
        setCards(prev => prev ? prev.map((c, i) => i === idx ? { ...c, quantity: Math.max(0, Math.min(59, q)) } : c) : prev)
    }
    const removeAt = (idx: number) => setCards(prev => prev ? prev.filter((_, i) => i !== idx) : prev)

    const total = useMemo(() => cards?.reduce((s, c) => s + c.quantity, 0) ?? 0, [cards])
    const comp = useMemo(() => {
        const b = { pokemon: 0, trainer: 0, energy: 0 }
        cards?.forEach(c => { b[bucketOf(c)] += c.quantity })
        return b
    }, [cards])

    const exportText = useMemo(() => {
        if (!cards) return ''
        const lines = cards.filter(c => c.quantity > 0).map(c => `${c.quantity} ${c.name}`)
        return `${lines.join('\n')}\n\n合計 ${total}枚`
    }, [cards, total])

    const doCopy = async () => {
        try { await navigator.clipboard.writeText(exportText); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* ignore */ }
    }

    const saveCurrent = () => {
        if (!cards) return
        const name = saveName.trim() || `マイデッキ ${saves.length + 1}`
        const entry: SavedDeck = { id: `${Date.now()}`, name, code: code.trim(), cards, savedAt: Date.now() }
        persist([entry, ...saves].slice(0, MAX_SAVES))
        setSaveName('')
    }
    const loadSave = (s: SavedDeck) => { setCards(s.cards); setCode(s.code); setError(null) }
    const deleteSave = (id: string) => persist(saves.filter(s => s.id !== id))

    const totalColor = total === 60 ? 'text-emerald-600' : 'text-amber-600'

    return (
        <div className="space-y-5">
            {/* 入力 */}
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <label className="block text-sm font-bold text-gray-800">デッキコードを読み込む</label>
                <p className="mt-0.5 text-xs text-gray-500">ポケモンカード公式のデッキコード（例：<span className="font-mono">xxxxxx-xxxxxx-xxxxxx</span>）を貼り付けてください。</p>
                <div className="mt-2 flex flex-col sm:flex-row gap-2">
                    <input
                        value={code}
                        onChange={e => setCode(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') importCode(code) }}
                        placeholder="デッキコードを貼り付け"
                        className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    <button
                        onClick={() => importCode(code)}
                        disabled={loading || !code.trim()}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-40"
                    >{loading ? '読込中…' : '読み込む'}</button>
                </div>
                {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            </div>

            {/* 保存済み */}
            {saves.length > 0 && (
                <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                    <div className="text-sm font-bold text-gray-800">保存したデッキ（この端末のみ）</div>
                    <ul className="mt-2 divide-y divide-gray-100">
                        {saves.map(s => (
                            <li key={s.id} className="flex items-center gap-2 py-2">
                                <button onClick={() => loadSave(s)} className="flex-1 min-w-0 text-left">
                                    <span className="block truncate text-sm font-bold text-gray-900">{s.name}</span>
                                    <span className="block text-[11px] text-gray-400">{s.cards.reduce((a, c) => a + c.quantity, 0)}枚 ・ {new Date(s.savedAt).toLocaleDateString('ja-JP')}</span>
                                </button>
                                <button onClick={() => loadSave(s)} className="shrink-0 rounded-md border border-blue-300 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-50">開く</button>
                                <button onClick={() => deleteSave(s.id)} className="shrink-0 rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-500 hover:bg-gray-50">削除</button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {cards && (
                <>
                    {/* 構成サマリー */}
                    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                            <div>
                                <div className="text-xs font-bold text-gray-500">合計</div>
                                <div className={`text-3xl font-black tabular-nums ${totalColor}`}>{total}<span className="text-base font-bold text-gray-400"> / 60</span></div>
                            </div>
                            <div className="flex gap-4">
                                <div><div className="text-xs text-gray-500">ポケモン</div><div className="text-xl font-black tabular-nums text-gray-900">{comp.pokemon}</div></div>
                                <div><div className="text-xs text-gray-500">トレーナーズ</div><div className="text-xl font-black tabular-nums text-gray-900">{comp.trainer}</div></div>
                                <div><div className="text-xs text-gray-500">エネルギー</div><div className="text-xl font-black tabular-nums text-gray-900">{comp.energy}</div></div>
                            </div>
                        </div>
                        {total !== 60 && (
                            <p className="mt-2 text-xs font-bold text-amber-700">
                                {total < 60 ? `あと ${60 - total}枚 追加が必要です（構築は合計60枚）。` : `${total - 60}枚 多いです（構築は合計60枚）。`}
                            </p>
                        )}
                        <p className="mt-1 text-[11px] text-gray-400">※各カードの「初手7枚」は最初の手札7枚に1枚以上含まれる確率、「サイド落ち」はサイド6枚に1枚以上落ちる確率（現在の合計{total}枚で計算）。</p>
                    </div>

                    {/* カード編集リスト */}
                    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                        <ul className="divide-y divide-gray-100">
                            {cards.map((c, i) => {
                                const pHand = pAtLeastOne(total, c.quantity, 7) * 100
                                const pPrize = pAtLeastOne(total, c.quantity, 6) * 100
                                return (
                                    <li key={i} className="flex items-center gap-3 p-3">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={c.imageUrl} alt={c.name} loading="lazy" className="h-14 w-10 shrink-0 rounded object-cover border border-gray-100" />
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-sm font-bold text-gray-900">{c.name}</div>
                                            <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                                                <span className="rounded bg-gray-100 px-1.5 py-0.5 font-bold text-gray-600">{subLabel(c)}</span>
                                                <span>初手7枚 <b className="text-gray-800">{pHand.toFixed(0)}%</b></span>
                                                <span>サイド落ち <b className="text-gray-800">{pPrize.toFixed(0)}%</b></span>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <button onClick={() => setQty(i, c.quantity - 1)} className="h-8 w-8 rounded-lg border border-gray-300 text-lg font-bold text-gray-700 hover:bg-gray-50" aria-label="減らす">−</button>
                                            <span className="w-7 text-center text-base font-black tabular-nums text-gray-900">{c.quantity}</span>
                                            <button onClick={() => setQty(i, c.quantity + 1)} className="h-8 w-8 rounded-lg border border-gray-300 text-lg font-bold text-gray-700 hover:bg-gray-50" aria-label="増やす">＋</button>
                                            <button onClick={() => removeAt(i)} className="ml-1 h-8 w-8 rounded-lg text-gray-300 hover:bg-red-50 hover:text-red-500" aria-label="削除">×</button>
                                        </div>
                                    </li>
                                )
                            })}
                        </ul>
                    </div>

                    {/* 保存・書き出し */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                            <div className="text-sm font-bold text-gray-800">このデッキを保存</div>
                            <div className="mt-2 flex gap-2">
                                <input value={saveName} onChange={e => setSaveName(e.target.value)} placeholder="デッキ名（任意）" className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none" />
                                <button onClick={saveCurrent} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700">保存</button>
                            </div>
                            <p className="mt-1.5 text-[11px] text-gray-400">保存はお使いの端末のブラウザ内のみ（最大{MAX_SAVES}件）。</p>
                        </div>
                        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                            <div className="flex items-center justify-between">
                                <div className="text-sm font-bold text-gray-800">デッキリストを書き出し</div>
                                <button onClick={doCopy} className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-50">{copied ? 'コピーしました' : 'コピー'}</button>
                            </div>
                            <textarea readOnly value={exportText} className="mt-2 h-24 w-full resize-none rounded-lg border border-gray-200 bg-gray-50 p-2 font-mono text-xs text-gray-700" />
                        </div>
                    </div>

                    {/* 関連ツール導線 */}
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/prize-check${code.trim() ? `?code=${encodeURIComponent(code.trim())}` : ''}`} className="rounded-lg border border-blue-300 bg-white px-3.5 py-2 text-sm font-bold text-blue-700 hover:bg-blue-50">🎯 サイド落ち確率を詳しく</Link>
                        <Link href="/practice" className="rounded-lg border border-indigo-300 bg-white px-3.5 py-2 text-sm font-bold text-indigo-700 hover:bg-indigo-50">🎮 一人回しで試す</Link>
                        <Link href="/simulator" className="rounded-lg border border-purple-300 bg-white px-3.5 py-2 text-sm font-bold text-purple-700 hover:bg-purple-50">🎲 初手シミュレーター</Link>
                    </div>
                </>
            )}
        </div>
    )
}
