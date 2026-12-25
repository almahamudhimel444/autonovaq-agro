import './globals.css';
import Providers from './providers';

export const metadata = {
  title: 'AutoNovaQ Agro',
  description: 'AutoNovaQ Agro — farm management SaaS for Bangladesh: crops, poultry, fish, livestock, stock, accounts, tasks and reports in Bangla and English.',
  icons: { icon: '/favicon.svg' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="bn">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
