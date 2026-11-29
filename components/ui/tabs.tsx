'use client';

import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      /*
       * `flex w-full`, not `inline-flex`.
       *
       * An inline-flex list sizes itself to its tabs, so `overflow-x-auto`
       * never had anything to clip: six report tabs measured 626px and
       * dragged the whole page sideways on a 360px phone — every screen, not
       * just the tab strip. Filling the parent makes the scroll happen inside
       * the strip, where it belongs.
       */
      'flex h-10 w-full max-w-full items-center justify-start gap-1 overflow-x-auto rounded-lg',
      'no-scrollbar bg-muted p-1 text-muted-foreground',
      className,
    )}
    {...props}
  />
));
TabsList.displayName = 'TabsList';

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      // shrink-0 so a scrolling strip scrolls rather than squeezing its tabs
      // into unreadable slivers.
      'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md',
      'px-3 py-1.5',
      'text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2',
      'focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
      'data-[state=active]:bg-background data-[state=active]:text-foreground',
      'data-[state=active]:shadow-sm [&_svg]:size-4',
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = 'TabsTrigger';

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = 'TabsContent';

export { Tabs, TabsList, TabsTrigger, TabsContent };
