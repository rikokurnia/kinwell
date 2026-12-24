import Providers from '@/components/providers'
import './family.css'
export const metadata = {
  title: 'Kinavi · Family dashboard',
  description: 'View the care updates shared with you on Kinavi. No family account required.',
  openGraph: {
    siteName: 'Kinavi',
    title: 'Kinavi · Shared care',
    description: 'Open your link to view a read-only family summary.',
  },
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
  icons: { icon: '/assets/kinavi.png', apple: '/assets/kinavi.png' },
}
export default function Layout({children}:{children:React.ReactNode}){return <Providers><main className="family">{children}</main></Providers>}
