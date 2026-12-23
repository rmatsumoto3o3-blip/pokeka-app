import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // デッキ写真読み取りで画像base64を送るため、Server Actionの上限を引き上げ（既定1MB）
  experimental: {
    serverActions: { bodySizeLimit: '5mb' },
  },
  // ユニアリ・ガンダムは撤去。旧URLは404にせずTOPへ恒久(301)リダイレクトし、被リンク評価を温存する。
  async redirects() {
    return [
      { source: '/unionarena', destination: '/', permanent: true },
      { source: '/unionarena/:path*', destination: '/', permanent: true },
      { source: '/gundam', destination: '/', permanent: true },
      { source: '/gundam/:path*', destination: '/', permanent: true },
    ]
  },
  images: {
    // Image Optimizationの変換回数(無料枠5K)超過＋Fluid CPU浪費対策。
    // 変換を無効化＝変換回数0・最適化CPU削減。リモート画像はVercelを経由せず直配信になり転送も減る。
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ovsqbhtxulnoekugwtxh.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'www.pokemon-card.com',
      },
      {
        protocol: 'https',
        hostname: 'm.media-amazon.com',
      },
      {
        protocol: 'https',
        hostname: 'assets.tcgdex.net',
      },
      {
        protocol: 'https',
        hostname: 'www.unionarena-tcg.com',
      },
      {
        protocol: 'https',
        hostname: 'files.bandai-tcg-plus.com',
      },
    ],
  },
};

export default nextConfig;
