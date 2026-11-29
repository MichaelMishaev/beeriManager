import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { FOCUS_RING } from './styles'

export const buttonVariants = cva(
  cn(
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap font-semibold transition-[background-color,color,transform] duration-150 active:scale-[.97] disabled:pointer-events-none disabled:opacity-50',
    FOCUS_RING
  ),
  {
    variants: {
      variant: {
        primary: 'bg-ag-navy text-white hover:bg-ag-navy-700',
        quiet: 'bg-transparent text-ag-ink-2 hover:bg-ag-sunken',
        outline: 'border-[1.5px] border-ag-line-strong bg-ag-surface text-ag-navy hover:bg-ag-sunken',
        link: 'bg-transparent text-ag-teal-600 hover:bg-ag-teal-50',
      },
      size: {
        md: 'h-[46px] gap-2 rounded-ag-md px-[18px] text-[15px]',
        lg: 'h-[50px] w-full gap-2 rounded-ag-md px-[18px] text-base',
        sm: 'h-11 gap-1.5 rounded-ag-sm px-2.5 text-sm',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  }
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, className, type = 'button', ...props },
  ref
) {
  return <button ref={ref} type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
})
