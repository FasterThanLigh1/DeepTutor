import { PRODUCT_NAME } from "@/lib/brand";
import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import "@/features/ui-layout/classic/classic.css";
import "@/features/ui-layout/modern/modern.css";
import "@/features/easy-mode/easy-mode.css";
import ThemeScript from "@/components/ThemeScript";
import ToastViewport from "@/components/common/ToastViewport";
import MotionProvider from "@/components/common/MotionProvider";
import SettingsReturnTracker from "@/components/settings/SettingsReturnTracker";
import { WorkspaceNavigation } from "@/components/workspaces/WorkspaceNavigation";
import { AppShellProvider } from "@/context/AppShellContext";
import { EasyModeProvider } from "@/features/easy-mode/EasyModeContext";
import { DEFAULT_LANGUAGE } from "@/i18n/languages";
import { I18nClientBridge } from "@/i18n/I18nClientBridge";

// The NHG typeface. It serves both --font-sans and --font-serif (globals.css).
const fontSans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans",
});

// Hangul subset of Pretendard Variable 1.3.9 (SIL OFL 1.1; "Pretendard" is a
// Reserved Font Name, so the subset is renamed — license in app/fonts/OFL.txt).
// Be Vietnam Pro covers Latin and stays first in every stack. This face has no
// Hanzi or kana, and its unicode-range is Hangul only, so a page with no
// Korean text never downloads it. Not preloaded: the variable file is the
// full syllable set, and English routes should not pay for it.
const fontHangul = localFont({
  src: "./fonts/hangul-sans-variable.woff2",
  display: "swap",
  weight: "45 930",
  style: "normal",
  variable: "--font-hangul",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value: "U+1100-11FF, U+3130-318F, U+A960-A97F, U+AC00-D7A3, U+D7B0-D7FF",
    },
  ],
});

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: "Agent-native intelligent learning companion",
  icons: {
    icon: [
      { url: "/brand/nhg-favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/brand/nhg-favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/brand/nhg-apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang={DEFAULT_LANGUAGE}
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${fontSans.variable} ${fontHangul.variable}`}
    >
      <head>
        <ThemeScript />
      </head>
      <body
        className="font-sans bg-[var(--background)] text-[var(--foreground)]"
        suppressHydrationWarning
      >
        <AppShellProvider>
          <SettingsReturnTracker />
          <WorkspaceNavigation />
          <MotionProvider>
            <I18nClientBridge>
              <EasyModeProvider>{children}</EasyModeProvider>
            </I18nClientBridge>
          </MotionProvider>
          <ToastViewport />
        </AppShellProvider>
      </body>
    </html>
  );
}
