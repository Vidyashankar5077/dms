import { Bell, BellOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'

/**
 * The document service has no notifications endpoint, so this never shows an
 * unread badge or sample messages: it opens onto an honest empty state.
 */
export function NotificationsMenu() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" aria-label="Notifications">
          <Bell aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3">
        <PopoverHeader>
          <PopoverTitle>Notifications</PopoverTitle>
          <PopoverDescription>Updates about your documents.</PopoverDescription>
        </PopoverHeader>
        <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-6 text-center">
          <BellOff className="size-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">You&rsquo;re all caught up</p>
          <p className="text-xs text-muted-foreground">
            No notifications are available. The document service does not provide a notification feed.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  )
}
