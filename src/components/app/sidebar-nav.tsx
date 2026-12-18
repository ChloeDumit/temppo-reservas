"use client";

import { Fragment, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { Icon } from "./icon";
import { Sheet } from "@/components/ui/sheet";
import { LocaleSwitch } from "./locale-switch";
import { LogoutButton } from "./logout-button";
import { ReplayTourButton } from "./guided-tour";
import type { NavItem } from "./nav-items";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const t = useTranslations("nav");

  return (
    <nav className="space-y-0.5">
      {items.map((item, i) => {
        const active = isActive(pathname, item.href);
        const heading = item.group && item.group !== items[i - 1]?.group ? t(`group${item.group}`) : null;
        return (
          <Fragment key={item.href}>
          {heading && (
            <p className="truncate px-1 pb-1 pt-4 text-center text-[10px] font-semibold uppercase tracking-wide text-muted lg:px-3 lg:text-left lg:text-[11px]">
              {heading}
            </p>
          )}
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              // Rail on tablets (icon over a small label, thumb-sized),
              // a row from desktop width.
              "flex flex-col items-center gap-1 rounded-md px-1 py-2.5 text-center text-[11px] leading-tight transition-colors lg:flex-row lg:gap-3 lg:px-3 lg:py-2 lg:text-left lg:text-sm",
              active
                ? "bg-accent-soft font-medium text-accent-ink"
                : "text-ink-soft hover:bg-sunken hover:text-ink",
            )}
          >
            <Icon name={item.icon} className="size-5 lg:size-[18px]" />
            <span className="max-w-full truncate">{t(item.label)}</span>
          </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}

/** Fields that bring up the phone's keyboard. */
function opensKeyboard(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  return el instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "hidden"].includes(el.type);
}

/**
 * True while she is typing. On an iPhone a fixed bar rides up with the
 * keyboard and, once it closes, can stay stuck halfway up the page until the
 * next scroll — so the bar steps aside while a field has the keyboard, which
 * also leaves the field more room.
 */
function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onIn = (e: FocusEvent) => {
      clearTimeout(timer);
      if (opensKeyboard(e.target)) setTyping(true);
    };
    // A beat before showing it again: moving from one field to the next
    // fires focusout and then focusin, and the bar should not flash between.
    const onOut = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setTyping(opensKeyboard(document.activeElement)), 150);
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);
  return typing;
}

/**
 * Phone navigation: four destinations plus "More".
 *
 * Everything the tab bar can't hold lives one tap away in a sheet, so no
 * section of the app is stranded off-screen on a phone.
 */
export function MobileTabBar({
  primary,
  overflow,
  user,
}: {
  primary: NavItem[];
  overflow: NavItem[];
  user: { name: string; email: string | null; roleLabel: string };
}) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const [moreOpen, setMoreOpen] = useState(false);
  const typing = useTyping();

  const hasOverflow = overflow.length > 0;
  const overflowActive = overflow.some((item) => isActive(pathname, item.href));

  return (
    <>
      <nav className={cn("fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md md:hidden", typing && "hidden")}>
        <div className="flex pb-nav-safe">
          {primary.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-tour={`tab:${item.href}`}
                className={cn(
                  "pressable flex min-w-0 flex-1 flex-col items-center gap-0.5 pt-2 text-[10px]",
                  active ? "font-bold text-ink" : "font-medium text-muted",
                )}
              >
                {/* The section you are in sits in a pill of the business colour. */}
                <span className={cn("flex h-8 w-12 items-center justify-center rounded-full transition-colors", active && "bg-accent-soft text-accent")}>
                  <Icon name={item.icon} className="size-[22px]" />
                </span>
                <span className="max-w-full truncate px-0.5">{t(item.label)}</span>
              </Link>
            );
          })}

          {/*
            Always rendered, even when there is no overflow: this sheet is the
            only place on a phone that holds the account details, language and
            log out. Students have few enough destinations to fit the bar, and
            without this they had no way to sign out.
          */}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            data-tour="tab:more"
            className={cn(
              "pressable flex min-w-0 flex-1 flex-col items-center gap-0.5 pt-2 text-[10px]",
              overflowActive ? "font-bold text-ink" : "font-medium text-muted",
            )}
          >
            <span className={cn("flex h-8 w-12 items-center justify-center rounded-full transition-colors", overflowActive && "bg-accent-soft text-accent")}>
              <Icon name={hasOverflow ? "more" : "users"} className="size-[22px]" />
            </span>
            <span>{hasOverflow ? t("more") : t("account")}</span>
          </button>
        </div>
      </nav>

      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={hasOverflow ? t("more") : t("account")}
      >
        <ul className="divide-y divide-line">
          {overflow.map((item, i) => {
            const active = isActive(pathname, item.href);
            const heading = item.group && item.group !== overflow[i - 1]?.group ? t(`group${item.group}`) : null;
            return (
              <li key={item.href}>
                {heading && (
                  <p className="pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">{heading}</p>
                )}
                <Link
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "pressable-row flex items-center gap-3.5 py-3.5 text-[15px]",
                    active ? "font-medium text-accent" : "text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      active ? "bg-accent-soft text-accent-ink" : "bg-sunken text-ink-soft",
                    )}
                  >
                    <Icon name={item.icon} className="size-[18px]" />
                  </span>
                  <span className="flex-1">{t(item.label)}</span>
                  <Icon name="chevronRight" className="size-4 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>

        <div className={cn("rounded-lg bg-sunken px-4 py-3.5", hasOverflow && "mt-5")}>
          <p className="truncate text-sm font-medium text-ink">{user.name}</p>
          {user.email && <p className="truncate text-xs text-muted">{user.email}</p>}
          <p className="mt-1 text-xs text-muted">{user.roleLabel}</p>
        </div>

        <div className="mt-3 border-t border-line pt-3">
          <ReplayTourButton label={t("replayTour")} />
        </div>

        <div className="mt-1 flex items-center justify-between gap-3">
          <LocaleSwitch />
          <LogoutButton />
        </div>
      </Sheet>
    </>
  );
}
