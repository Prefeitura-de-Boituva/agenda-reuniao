import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { BottomNav, Header, MainContent } from "@/components/layout";
import { QueryProvider } from "@/components/providers/QueryProvider";

// Fontes embutidas no repositório: o build da imagem Docker não depende de
// acesso a fonts.googleapis.com (comum em redes restritas).
const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1e40af",
};

export const metadata: Metadata = {
  title: "Agenda de Reuniões — Boituva",
  description:
    "Sistema de agendamento de salas de reunião da Prefeitura de Boituva",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Agenda",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex h-dvh flex-col overflow-hidden bg-background text-foreground md:h-auto md:min-h-dvh md:overflow-visible">
        <QueryProvider>
          <Header />
          <MainContent>{children}</MainContent>
          <BottomNav />
        </QueryProvider>
      </body>
    </html>
  );
}
