import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

const ChromeTabs = TabsPrimitive.Root;

const ChromeTabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "flex items-end bg-gradient-to-b from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-900",
      "border-b border-slate-200 dark:border-slate-700",
      className,
    )}
    {...props}
  />
));
ChromeTabsList.displayName = TabsPrimitive.List.displayName;

const ChromeTabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      // Base styling
      "relative inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium",
      "min-w-[140px] max-w-[200px] whitespace-nowrap",
      "transition-all duration-200 ease-out",
      "border-t border-l border-r rounded-t-lg",
      // Inactive tab styling
      "bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-700 dark:to-slate-800",
      "text-slate-600 dark:text-slate-400",
      "border-slate-300 dark:border-slate-600",
      "hover:from-slate-50 hover:to-slate-150 dark:hover:from-slate-600 dark:hover:to-slate-700",
      "hover:text-slate-700 dark:hover:text-slate-300",
      // Active tab styling
      "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900",
      "data-[state=active]:text-slate-900 dark:data-[state=active]:text-slate-100",
      "data-[state=active]:border-slate-200 dark:data-[state=active]:border-slate-700",
      "data-[state=active]:border-b-white dark:data-[state=active]:border-b-slate-900",
      "data-[state=active]:shadow-sm",
      "data-[state=active]:z-10",
      // Focus states
      "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2",
      "disabled:pointer-events-none disabled:opacity-50",
      // Add bottom border to connect with content
      "border-b border-slate-200 dark:border-slate-700",
      "data-[state=active]:border-b-transparent",
      className,
    )}
    {...props}
  />
));
ChromeTabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const ChromeTabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "bg-white dark:bg-slate-900 p-6",
      "border-l border-r border-b border-slate-200 dark:border-slate-700",
      "rounded-b-lg",
      "ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className,
    )}
    {...props}
  />
));
ChromeTabsContent.displayName = TabsPrimitive.Content.displayName;

export { ChromeTabs, ChromeTabsList, ChromeTabsTrigger, ChromeTabsContent };
