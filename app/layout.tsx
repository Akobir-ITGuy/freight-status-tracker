import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import AuthGuard from "./components/AuthGuard";
import ThemeSync from "./components/ThemeSync";
import SplashScreen from "./components/SplashScreen";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CargoJet Ops Tracker",
  description: "CargoJet Logistics & Forwarding: operations tracker",
  applicationName: "CargoJet Ops Tracker",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "CargoJet Ops", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* apply the saved theme before the first paint (no white flash) */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=location.pathname.indexOf('/track')===0,d=t?(localStorage.getItem('trackDark')!==null?localStorage.getItem('trackDark')==='true':matchMedia('(prefers-color-scheme: dark)').matches):localStorage.getItem('darkMode')==='true';if(d){document.documentElement.classList.add('dark');var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content','#111827')}}catch(e){}" }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeSync />
        <SplashScreen />
        <AuthGuard />
        {children}
      </body>
    </html>
  );
}
