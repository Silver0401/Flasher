import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Flasher",
  description: "Convierte tus apuntes en repasos que sí regresan a tiempo.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
