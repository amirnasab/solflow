import type { ReactNode } from "react";

export const metadata = {
  title: "Flow",
  description: "Mermaid diagrams with collapsible subgraphs",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
