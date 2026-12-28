import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Galaxy Parivar | Society Admin', description: 'Society management dashboard' };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="mr"><body>{children}</body></html>; }
