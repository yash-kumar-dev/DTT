import type { Metadata } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/theme-provider';
export const metadata: Metadata = { title: 'StudyBuddy — Your semester, in rhythm', description: 'A calmer way to plan, focus, and thrive through your B.Tech semester.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" suppressHydrationWarning><body><ThemeProvider>{children}</ThemeProvider></body></html>; }
