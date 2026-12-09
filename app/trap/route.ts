import { NextRequest } from 'next/server'

/**
 * ハニーポット（ボット炙り出し用の罠）。
 *
 * - このURLへのリンクは layout.tsx に「人間には見えない隠しリンク」として1本だけ存在する。
 * - robots.txt では /trap を Disallow 済み。
 *   → お行儀のいいクローラ(Googlebot等)は robots を見て踏まない。CSSを評価するブラウザも
 *     display:none で見えないので踏まない。踏むのは「robotsを無視し、生HTMLのhrefを根こそぎ
 *     辿るだけのスクレイパー」＝ただデータを奪うだけのボットだけ。
 * - 広告なし・実データなし・noindex。ここに来た時点で「ブロック候補」確定。
 * - DB書き込みゼロ。Vercelのランタイムログに1行出すだけなのでコスト増なし。
 *   Vercel → Logs で "HONEYPOT_HIT" を検索すると、Deny に追加すべきIP/国/UAが集まる。
 *   ※ 自動ブロックはしない（＝誤爆して人間を締め出す事故を防ぐ）。ログを見て手動で
 *     Firewall の Deny（IP もしくは AS番号）に入れる運用。
 */

export const dynamic = 'force-dynamic' // キャッシュさせず必ず実行＝確実にログを取る
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
    const h = req.headers
    const ip = (h.get('x-forwarded-for') || h.get('x-real-ip') || '').split(',')[0].trim()
    const city = h.get('x-vercel-ip-city')

    const hit = {
        ip,
        country: h.get('x-vercel-ip-country') || '',
        region: h.get('x-vercel-ip-country-region') || '',
        city: city ? decodeURIComponent(city) : '',
        ua: h.get('user-agent') || '',
        referer: h.get('referer') || '',
        path: req.nextUrl.pathname + req.nextUrl.search,
        at: new Date().toISOString(),
    }

    // Vercel Logs に残す唯一の出力。先頭タグで検索・集計しやすくしている。
    console.warn('HONEYPOT_HIT ' + JSON.stringify(hit))

    // 中身は無価値なダミー。広告タグは一切載せない（＝ボットのインプレでAdSense無効比率を汚さない）。
    const body =
        '<!doctype html><html lang="ja"><head><meta name="robots" content="noindex, nofollow">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1"><title> </title></head>' +
        '<body><p>No content.</p></body></html>'

    return new Response(body, {
        status: 200,
        headers: {
            'content-type': 'text/html; charset=utf-8',
            'x-robots-tag': 'noindex, nofollow',
            'cache-control': 'no-store',
        },
    })
}
