'use client'
import {useState} from 'react'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {MotionConfig} from 'motion/react'
import "@fontsource-variable/mona-sans"
import "./kinwell.css"

export default function Providers({children}:{children:React.ReactNode}){
 const [client]=useState(()=>new QueryClient())
 return <QueryClientProvider client={client}><MotionConfig reducedMotion="user"><div className="kin sky">{children}</div></MotionConfig></QueryClientProvider>
}
