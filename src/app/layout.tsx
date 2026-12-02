import type { Metadata } from "next";
import { Forum, Lato } from "next/font/google";
import "./globals.css";
import "./premium.css";
import "./redesign.css";
import "./design-tokens.css";
import "./atmosphere.css";
import "./navigation.css";
import "./modules.css";
import "./animations.css";
import NotificationCenter from "@/components/notification-center";
import PresenceHeartbeat from "@/components/presence-heartbeat";
import PerformanceGuard from "@/components/performance-guard";
import TicketTabNotifications from "@/components/ticket-tab-notifications";
import DialogA11y from "@/components/dialog-a11y";
import DialogMotion from "@/components/dialog-motion";
import { ThemeProvider } from "@/components/theme-provider";
import ThemeScope from "@/components/theme-scope";

const forum = Forum({
  variable: "--font-forum",
  subsets: ["latin"],
  weight: "400",
});

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["300", "400", "700", "900"],
});

export const metadata: Metadata = {
  title: "OrbitDesk | ICT Command Center",
  description: "OrbitDesk ICT support and asset management command center.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${forum.variable} ${lato.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('orbitdesk-theme');var d=t==='light'?'light':t==='dark'?'dark':(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.dataset.theme=d;document.documentElement.style.colorScheme=d;}catch(e){}})();",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col"><PerformanceGuard /><PresenceHeartbeat />
        <DialogA11y />
        <DialogMotion />
        <TicketTabNotifications />
        <NotificationCenter />
        <ThemeProvider>
          <ThemeScope>{children}</ThemeScope>
        </ThemeProvider></body>
    </html>
  );
}
