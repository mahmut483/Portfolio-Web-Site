import { Suspense } from "react";
import AdminNav, { AdminNavFallback } from "./AdminNav";

// Panel chrome (navigation). No auth check here on purpose: layouts don't protect their pages.
// The nav reads the path for its active tab, so it streams in (dynamic routes prerender without it).
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<AdminNavFallback />}>
        <AdminNav />
      </Suspense>
      {children}
    </>
  );
}
