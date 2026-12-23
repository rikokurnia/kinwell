import { Dialog as Primitive } from "radix-ui"
import { X } from "lucide-react"
import { Button } from "./button"

export const Dialog=Primitive.Root
export const DialogTrigger=Primitive.Trigger
export const DialogTitle=Primitive.Title
export const DialogClose=Primitive.Close
export function DialogContent({title,children}:{title:string;children:React.ReactNode}){
 return <Primitive.Portal><Primitive.Overlay className="veil"/><Primitive.Content className="sheet kin" aria-describedby={undefined}>
 <header className="row spread"><DialogTitle>{title}</DialogTitle><DialogClose asChild><Button variant="ghost" size="icon" aria-label="Close dialog"><X/></Button></DialogClose></header>
 {children}</Primitive.Content></Primitive.Portal>
}
