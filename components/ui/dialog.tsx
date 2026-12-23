'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm',
      /*
       * Opening is animated; closing is not, and that is deliberate.
       *
       * Radix keeps a closing element mounted until its exit animation fires
       * `animationend`. When that event does not arrive — and in this app it
       * did not — the overlay stays in the DOM covering the whole screen, and
       * the till is dead until someone reloads the page. A cashier with a
       * queue in front of them has no idea that is what happened.
       *
       * With no exit animation the element unmounts on the same frame. The
       * cost is 150ms of fade nobody asked for; the alternative was a POS that
       * stops accepting clicks after a receipt is closed.
       */
      'data-[state=open]:animate-in data-[state=open]:fade-in-0',
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = 'DialogOverlay';

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    size?: 'sm' | 'default' | 'lg' | 'xl' | 'full';
    hideClose?: boolean;
  }
>(({ className, children, size = 'default', hideClose, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        /*
         * A sheet on a phone, a centred dialog from `sm` up.
         *
         * A centred box on a 360px screen puts its buttons in the middle of
         * the display, where a thumb holding the phone cannot reach them, and
         * the on-screen keyboard then covers whatever is being typed into.
         * Anchored to the bottom edge instead, the form grows upward and its
         * buttons stay where the hand already is.
         */
        'fixed inset-x-0 bottom-0 z-50 flex max-h-[92vh] w-full flex-col gap-4',
        'overflow-y-auto rounded-t-2xl border border-b-0 border-border',
        'bg-background p-5 shadow-pop duration-200',
        // After p-5, or tailwind-merge drops it as a narrower duplicate.
        'pb-[max(1.25rem,env(safe-area-inset-bottom))]',
        'sm:inset-x-auto sm:bottom-auto sm:start-1/2 sm:top-1/2 sm:w-[calc(100vw-2rem)]',
        'sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border-b sm:pb-5',
        // No exit animation — see DialogOverlay above for why.
        'data-[state=open]:animate-in data-[state=open]:fade-in-0',
        'data-[state=open]:zoom-in-95',
        size === 'sm' && 'sm:max-w-sm',
        size === 'default' && 'sm:max-w-lg',
        size === 'lg' && 'sm:max-w-2xl',
        size === 'xl' && 'sm:max-w-4xl',
        size === 'full' && 'sm:max-w-[min(90rem,calc(100vw-4rem))]',
        className,
      )}
      {...props}
    >
      {children}
      {!hideClose ? (
        <DialogPrimitive.Close
          className={cn(
            'absolute end-4 top-4 rounded-md p-1 text-muted-foreground opacity-70',
            'transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring',
          )}
        >
          <X className="size-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      ) : null}
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = 'DialogContent';

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1.5 pe-8 text-start', className)} {...props} />;
}

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2',
        className,
      )}
      {...props}
    />
  );
}

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-lg font-semibold leading-tight tracking-tight', className)}
    {...props}
  />
));
DialogTitle.displayName = 'DialogTitle';

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DialogDescription.displayName = 'DialogDescription';

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
