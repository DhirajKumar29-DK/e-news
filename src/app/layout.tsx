import type { Metadata, Viewport } from 'next';
import {
  Inter,
  Merriweather,
  Noto_Sans_Devanagari,
  Noto_Serif_Devanagari,
  Plus_Jakarta_Sans,
  Mukta,
  Poppins,
  Rozha_One,
} from 'next/font/google';
import './globals.css';
import { LanguageProvider } from '@/context/LanguageContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { CapacitorBridge, GlobalMobileBottomNav, PullToRefresh, NotificationPermissionModal } from '@/components/common';
import { SITE_URL } from '@/config/env';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-inter',
  display: 'swap',
});

const merriweather = Merriweather({
  subsets: ['latin'],
  weight: ['400', '700', '900'],
  variable: '--font-merriweather',
  display: 'swap',
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-noto-sans-devanagari',
  display: 'swap',
});

const notoSerifDevanagari = Noto_Serif_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '600', '700', '900'],
  variable: '--font-noto-serif-devanagari',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const mukta = Mukta({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-mukta',
  display: 'swap',
});

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-poppins',
  display: 'swap',
});

const rozhaOne = Rozha_One({
  subsets: ['devanagari', 'latin'],
  weight: '400',
  variable: '--font-rozha-one',
  display: 'swap',
});

const fontVariables = [
  inter.variable,
  merriweather.variable,
  notoSansDevanagari.variable,
  notoSerifDevanagari.variable,
  plusJakartaSans.variable,
  mukta.variable,
  poppins.variable,
  rozhaOne.variable,
].join(' ');

const prePaintThemeAndLangScript = `(function(){try{var t=localStorage.getItem('e_news_theme');var d=t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}var p=window.location.pathname||'';if(p.indexOf('/admin')===0||p.indexOf('/epaper')===0){document.documentElement.classList.remove('lang-hi','lang-en');return;}var l=localStorage.getItem('vartiq_lang');if(l!=='en'&&l!=='hi'){l=document.cookie.indexOf('googtrans=/auto/en')!==-1?'en':'hi';}document.documentElement.classList.remove('lang-hi','lang-en');document.documentElement.classList.add(l==='en'?'lang-en':'lang-hi');}catch(e){}})();`;

const siteUrl = SITE_URL;

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover'
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Vartiq | Latest News, India & World Updates',
    template: '%s | Vartiq'
  },
  description: 'Stay ahead with Vartiq. Trusted breaking news from India and the world covering politics, cricket, business, tech, and entertainment.',
  keywords: [
    'Vartiq',
    'Vartiq News',
    'वार्तिक',
    'Latest News',
    'India News',
    'Breaking News Today',
    'Cricket News',
    'World News',
    'Tech & Science',
    'Business & Stock Market',
    'Education & Exams',
    'Entertainment News',
    'Vande Bharat',
    'ISRO Missions'
  ],
  authors: [{ name: 'Vartiq Editorial Bureau', url: siteUrl }],
  creator: 'Vartiq Media Network',
  publisher: 'Vartiq',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/vartiq-icon.png', type: 'image/png' },
      { url: '/favicon.ico', sizes: '32x32' }
    ],
    shortcut: '/vartiq-icon.png',
    apple: '/vartiq-icon.png'
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: siteUrl,
    siteName: 'Vartiq',
    title: 'Vartiq | Latest News, Breaking Stories & Global Coverage',
    description: 'Trusted 24/7 digital news reporting from India and around the world covering politics, business, sports, entertainment, technology, and lifestyle.',
    images: [
      {
        url: '/vartiq-logo.png',
        width: 1200,
        height: 630,
        alt: 'Vartiq - Leading Digital News Portal'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vartiq | Latest News & Breaking Stories',
    description: 'Real-time breaking news, geopolitical analysis, cricket scores, and lifestyle trends from Vartiq.',
    creator: '@VartiqNews',
    images: ['/vartiq-logo.png']
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jsonLdOrg = {
    '@context': 'https://schema.org',
    '@type': 'NewsMediaOrganization',
    'name': 'Vartiq',
    'url': siteUrl,
    'logo': {
      '@type': 'ImageObject',
      'url': `${siteUrl}/vartiq-logo.png`,
      'width': 400,
      'height': 120
    },
    'sameAs': [
      'https://twitter.com/VartiqNews',
      'https://facebook.com/VartiqNews',
      'https://instagram.com/VartiqNews'
    ],
    'publishingPrinciples': `${siteUrl}/editorial-guidelines`,
    'correctionsPolicy': `${siteUrl}/corrections`
  };

  const jsonLdWebsite = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    'name': 'Vartiq',
    'url': siteUrl,
    'potentialAction': {
      '@type': 'SearchAction',
      'target': `${siteUrl}/latest?search={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  };

  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prePaintThemeAndLangScript }} />
        <link rel="icon" href="/vartiq-icon.png" type="image/png" />
        <link rel="shortcut icon" href="/vartiq-icon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        {/* Schema.org NewsMediaOrganization */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdOrg) }}
        />
        {/* Schema.org WebSite SearchAction */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdWebsite) }}
        />
      </head>
      <body suppressHydrationWarning className="antialiased selection:bg-red-500 selection:text-white">
        <ThemeProvider>
          <CapacitorBridge />
          <LanguageProvider>
            <PullToRefresh />
            <NotificationPermissionModal />
            {children}
            <GlobalMobileBottomNav />
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
