import Providers from '@/components/providers'
import {CareProvider} from '@/hooks/use-care'
export const metadata = {
  title: 'Kinwell · Your care team',
  description: 'Plan appointments, review visits and check in with Milo, Luna and Nori.',
  icons: { icon: '/assets/icons/paw.webp' },
}
export default function DashboardLayout({children}:{children:React.ReactNode}){
 return <Providers><CareProvider>{children}</CareProvider></Providers>
}
