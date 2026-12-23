import * as React from "react"
import { Slot } from "radix-ui"
import { cva, type VariantProps } from "class-variance-authority"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...values:ClassValue[]){return twMerge(clsx(values))}

const buttonVariants = cva("inline-flex shrink-0 items-center justify-center gap-2 rounded-full transition disabled:opacity-50 disabled:pointer-events-none focus-visible:ring-4 focus-visible:ring-blue-300 active:scale-[.97]", {
 variants:{
 variant:{default:"primary", outline:"outline-btn", ghost:"hover:bg-blue-100/60", soft:"soft"},
 size:{default:"action", icon:"round", sm:"small-btn"}
 },defaultVariants:{variant:"default",size:"default"}
})
export function Button({asChild=false,variant,size,className,...props}:React.ComponentProps<"button">&VariantProps<typeof buttonVariants>&{asChild?:boolean}){
 const Comp=asChild?Slot.Root:"button"
 return <Comp data-slot="button" className={cn(buttonVariants({variant,size}),className)} {...props}/>
}
