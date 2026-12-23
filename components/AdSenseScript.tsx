'use client';

import { useEffect, useState } from 'react';
import Script from 'next/script';

declare global {
    interface Window {
        adsbygoogle: any[];
    }
}

export default function AdSenseScript() {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        // AdSense preview and Auto Ads can conflict with Next.js hydration.
        // Delaying the script load until after the component has mounted on the client
        // helps avoid "Application error: a client-side exception has occurred".
        setMounted(true);
    }, []);

    if (!mounted) return null;

    // 自動広告（アンカー/オーバーレイ等）は AdSense 管理画面側の Auto Ads 設定で制御する。
    // adsbygoogle.js は読み込み時に自動でページレベル広告を初期化するため、
    // ここで enable_page_level_ads を push すると二重初期化になり、
    // 「Only one 'enable_page_level_ads' allowed per page」エラーになる（push はしない）。
    return (
        <Script
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2951381820280282"
            crossOrigin="anonymous"
            strategy="lazyOnload"
        />
    );
}
