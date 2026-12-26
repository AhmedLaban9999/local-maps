import type { Metadata, Viewport } from "next";
import { Alexandria } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

// Domty's brand typeface (domty.org), variable 100–900.
const alexandria = Alexandria({
  variable: "--font-alexandria",
  subsets: ["arabic", "latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "خرائط خطوط التوزيع · دومتي", template: "%s · دومتي" },
  description: "لوحة تفاعلية لعرض خطوط التوزيع وحدودها على الخريطة.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f5fb" },
    { media: "(prefers-color-scheme: dark)", color: "#051230" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${alexandria.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="h-full overflow-hidden">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <NuqsAdapter>
            <TooltipProvider delay={250}>{children}</TooltipProvider>
          </NuqsAdapter>
          <Toaster position="bottom-center" dir="rtl" />
        </ThemeProvider>
      </body>
    </html>
  );
}
