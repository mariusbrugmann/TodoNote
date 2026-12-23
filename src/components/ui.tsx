import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { ChevronDown } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export function Tooltip({
  label,
  keys,
  side = "top",
  children,
}: {
  label: string;
  keys?: string;
  side?: "top" | "bottom" | "left" | "right";
  children: React.ReactElement;
}) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          collisionPadding={10}
          className="pointer-events-none z-90 animate-pop rounded-[7px] border border-border bg-popup px-2 py-1 text-xs font-medium shadow-md"
        >
          {label}
          {keys && <span className="ml-1.5 opacity-70">{keys}</span>}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

type IconButtonProps = React.ComponentProps<"button"> & { label: string };

export function IconButton({ label, className, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-[7px] text-muted-foreground transition-colors",
        "hover:bg-accent hover:text-foreground disabled:opacity-40 data-[state=open]:bg-accent [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export function Button({
  tone = "quiet",
  className,
  ...props
}: React.ComponentProps<"button"> & { tone?: "primary" | "quiet" | "danger" }) {
  return (
    <button
      type="button"
      className={cn(
        "h-8 rounded-[8px] px-3 text-[13px] font-medium transition-colors disabled:opacity-40",
        tone === "primary" && "bg-brand text-brand-foreground hover:opacity-90",
        tone === "quiet" && "hover:bg-accent",
        tone === "danger" && "bg-danger-soft text-danger hover:brightness-110",
        className,
      )}
      {...props}
    />
  );
}

/** The system dropdown list with our own closed look. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative flex min-w-0">
      <select
        className={cn("h-8 w-full appearance-none truncate rounded-[8px] pr-7 pl-2 text-[13px]", className)}
        {...props}
      />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2"
      />
    </span>
  );
}

/** A small labelled control, like the due date under a todo's title. */
export const CHIP =
  "-ml-2 flex h-8 items-center gap-1.5 rounded-[8px] px-2 text-[13.5px] text-muted-foreground transition-colors hover:bg-accent data-[state=open]:bg-accent [&_svg]:size-4";

export const MenuRoot = Menu.Root;
export const MenuTrigger = Menu.Trigger;

export function MenuContent(props: Menu.DropdownMenuContentProps) {
  return (
    <Menu.Portal>
      <Menu.Content
        align="end"
        sideOffset={4}
        collisionPadding={10}
        className="z-60 min-w-44 animate-pop rounded-[10px] border border-border bg-popup p-1 shadow-xl"
        {...props}
      />
    </Menu.Portal>
  );
}

export const MENU_ITEM =
  "flex h-8 cursor-pointer items-center gap-2 rounded-[7px] px-2 text-[13px] outline-none data-disabled:pointer-events-none data-disabled:opacity-40 data-highlighted:bg-accent [&_svg]:size-4 [&_svg]:text-muted-foreground";

export function MenuItem({ danger, className, ...props }: Menu.DropdownMenuItemProps & { danger?: boolean }) {
  return (
    <Menu.Item className={cn(MENU_ITEM, danger && "text-danger [&_svg]:text-danger", className)} {...props} />
  );
}

export function MenuCheck({ children, ...props }: Menu.DropdownMenuCheckboxItemProps) {
  return (
    <Menu.CheckboxItem className={MENU_ITEM} {...props}>
      <span className="grid size-4 place-items-center rounded-[4px] border border-input">
        <Menu.ItemIndicator className="size-2 rounded-[2px] bg-brand" />
      </span>
      {children}
    </Menu.CheckboxItem>
  );
}

export const MenuSeparator = () => <Menu.Separator className="my-1 h-px bg-border" />;

export function Dialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-70 grid place-items-center bg-black/45 p-6">
          <DialogPrimitive.Content
            {...(!description && { "aria-describedby": undefined })}
            className="flex max-h-full w-full max-w-110 animate-pop flex-col rounded-[14px] border border-border bg-popup p-5 shadow-xl outline-none"
          >
            <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            )}
            {children}
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** A one-line name field. Enter or clicking away keeps it, Escape drops it. */
export function NameField({
  initial = "",
  label,
  placeholder,
  className,
  onSave,
  onClose,
}: {
  initial?: string;
  label: string;
  placeholder?: string;
  className?: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const finished = React.useRef(false);
  const finish = (value: string | null) => {
    if (finished.current) return;
    finished.current = true;
    const name = value?.trim();
    if (name && name !== initial) onSave(name);
    onClose();
  };
  return (
    <input
      autoFocus
      aria-label={label}
      placeholder={placeholder}
      defaultValue={initial}
      maxLength={80}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => finish(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) finish(e.currentTarget.value);
        if (e.key === "Escape") {
          e.preventDefault();
          finish(null);
        }
      }}
      className={cn(
        "h-8 w-full min-w-0 rounded-[8px] border border-input bg-card px-2 text-[13px] placeholder:text-muted-foreground",
        className,
      )}
    />
  );
}
