"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex min-w-0 flex-col gap-2", className)}
      {...props}
    />
  );
}

// Names in a rounded tray. The open one is raised on paper. A list too long
// for a narrow panel scrolls sideways.
function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "pm-scroll-x relative flex min-h-(--control-h) w-full shrink-0 items-stretch gap-1 rounded-full bg-[color-mix(in_oklab,var(--jade)_12%,transparent)] p-1 text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap text-muted-foreground transition-[color,background-color,box-shadow] duration-200 outline-none before:pointer-events-none before:absolute before:-inset-y-1 before:inset-x-0 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-[var(--tab-on)] data-[state=active]:text-jade-ink data-[state=active]:shadow-[0_1px_3px_rgb(24_70_66/0.16)] motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:stroke-[2] [&_svg:not([class*='size-'])]:size-[1.1em]",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("min-w-0 flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
