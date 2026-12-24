import Providers from '@/components/providers'
import {CareProvider} from '@/hooks/use-care'
export const metadata = {
  title: 'Kinavi · Your care team',
  description: 'Plan appointments, review visits and check in with Milo, Luna and Nori.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  icons: { icon: '/assets/kinavi.png', apple: '/assets/kinavi.png' },
}
export default function DashboardLayout({children}:{children:React.ReactNode}){
 return <Providers><CareProvider>{children}</CareProvider></Providers>
}
