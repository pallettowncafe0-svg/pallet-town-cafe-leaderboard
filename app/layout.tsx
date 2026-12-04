import type { Viewport } from "next";
import type { ReactNode } from "react";
import "./styles.css";
import "./mobile.css";
export const metadata = { title:"Pallet Town Cafe | Leaderboard", description:"Lifetime Hall of Fame and battle records" };
// Edge-to-edge painting with safe-area padding; keep pinch zoom available.
export const viewport: Viewport = {
  width:"device-width", initialScale:1, viewportFit:"cover", interactiveWidget:"resizes-content", colorScheme:"dark",
  themeColor:[{media:"(prefers-color-scheme: light)",color:"#090909"},{media:"(prefers-color-scheme: dark)",color:"#090909"}],
};
export default function Layout({children}:{children:ReactNode}) { return <html lang="en"><body>{children}</body></html>; }


