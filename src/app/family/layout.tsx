import Providers from '@/components/providers'
import './family.css'
export const metadata = {
  title: 'Kinwell · Family dashboard',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
  icons: { icon: '/assets/icons/paw.webp' },
}
export default function Layout({children}:{children:React.ReactNode}){return <Providers><main className="family">{children}</main></Providers>}
