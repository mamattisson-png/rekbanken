import './globals.css';
import Shell from '@/components/Shell';

export const metadata = {
  title: 'Rekbanken',
  description: 'Dina egna rekar, framme när hästen startar.',
  manifest: '/manifest.json',
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192' }], apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Rekbanken', statusBarStyle: 'default' }
};

export const viewport = { themeColor: '#16352a', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="sv" suppressHydrationWarning>
      <head>
        {/* Mörkt läge sätts före första målningen, så att sidan inte blinkar ljust */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('tema')==='mork')document.documentElement.dataset.tema='mork'}catch(e){}" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet" />
      </head>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
