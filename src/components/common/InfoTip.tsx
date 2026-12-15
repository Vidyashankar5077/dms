import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

/**
 * An (i) button that reveals a short explanation on hover and keyboard focus.
 * It brings its own provider so it also works where the app-level one is absent.
 */
export function InfoTip({ label, children }: { label: string; children: string }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="rounded-full text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Info className="size-4" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6}>
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
