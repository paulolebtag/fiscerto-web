import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Design System · fiscerto.com",
  description: "Documentação viva do design system Fiscerto.",
};

export default function DesignSystemLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
