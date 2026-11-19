import type { Metadata } from "next";
import { DM_Serif_Display, Nunito } from "next/font/google";
import "./globals.css";
import "./premium.css";
import NotificationCenter from "@/components/notification-center";
import PresenceHeartbeat from "@/components/presence-heartbeat";
import PerformanceGuard from "@/components/performance-guard";
import TicketTabNotifications from "@/components/ticket-tab-notifications";
import { ThemeProvider } from "@/components/theme-provider";
import ThemeScope from "@/components/theme-scope";

const dmSerif = DM_Serif_Display({
  variable: "--font-dm-serif",
  subsets: ["latin"],
  weight: "400",
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "OrbitDesk | ICT Command Center",
  description: "OrbitDesk ICT support and asset management command center.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSerif.variable} ${nunito.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('orbitdesk-theme');var d=t==='light'?'light':'dark';document.documentElement.dataset.theme=d;document.documentElement.style.colorScheme=d;}catch(e){}})();",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col"><PerformanceGuard /><PresenceHeartbeat />
        <TicketTabNotifications />
        <NotificationCenter />
        <ThemeProvider>
          <ThemeScope>{children}</ThemeScope>
        </ThemeProvider></body>
    </html>
  );
}
