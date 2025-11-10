import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Frontdesk Supervisor Dashboard',
  description: 'Manage help requests and knowledge base for the Voice AI system',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <div className="min-h-screen bg-gray-50">
          <header className="bg-white shadow-sm border-b border-gray-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
              <h1 className="text-2xl font-bold text-gray-900">
                Frontdesk Supervisor Dashboard
              </h1>
              <p className="text-sm text-gray-600 mt-1">
                Manage customer support escalations and AI knowledge base
              </p>
              <nav className="mt-4 flex gap-4">
                <a
                  href="/"
                  className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                >
                  Help Requests
                </a>
                <a
                  href="/knowledge-base"
                  className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                >
                  Knowledge Base
                </a>
              </nav>
            </div>
          </header>
          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
