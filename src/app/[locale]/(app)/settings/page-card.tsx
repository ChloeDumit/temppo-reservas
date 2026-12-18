"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Spinner } from "@/components/ui/spinner";
import { Icon } from "@/components/app/icon";
import { PHOTO_ACCEPT, shrinkPagePhoto } from "@/lib/logo/shrink";
import { CHIPS_MAX, GALLERY_MAX, PAGE_FONTS, PAGE_STYLES, type PageFont, type PageStyle, type SectionKey } from "@/lib/page-style";
import { addPageImageAction, removePageImageAction, updatePageAction, type ActionState } from "./actions";

type Values = {
  pageStyle: PageStyle;
  pageFont: PageFont;
  pageTagline: string;
  pageNotice: string;
  pageChips: string[];
  pageQuote: string;
  pageQuoteBy: string;
  instagram: string;
  /** In order, with whether each is shown. */
  sections: { key: SectionKey; on: boolean }[];
};

const FONT_FAMILY: Record<PageFont, string> = {
  MODERN: "var(--font-display)",
  ELEGANT: "var(--font-elegant), Georgia, serif",
  SOFT: "var(--font-brand-face), ui-rounded, sans-serif",
};

/** A tiny drawing of each style, so the choice is seen rather than read. */
function Thumb({ style }: { style: PageStyle }) {
  return (
    <span className="block h-16 overflow-hidden rounded-lg border border-line bg-paper" aria-hidden>
      {style === "CLASSIC" && (
        <span className="flex h-full flex-col items-center gap-1 pt-2">
          <span className="h-1.5 w-10 rounded-full bg-ink/70" />
          <span className="h-1 w-14 rounded-full bg-ink/20" />
          <span className="mt-1 h-5 w-16 rounded bg-surface ring-1 ring-line" />
        </span>
      )}
      {style === "COVER" && (
        <span className="flex h-full flex-col">
          <span className="h-7 bg-accent-soft" />
          <span className="-mt-2 ml-2 size-4 rounded bg-accent ring-2 ring-paper" />
          <span className="ml-2 mt-1 h-1.5 w-10 rounded-full bg-ink/70" />
        </span>
      )}
      {style === "BOLD" && (
        <span className="flex h-full flex-col">
          <span className="flex h-9 flex-col justify-end gap-0.5 rounded-b-lg bg-accent px-2 pb-1.5">
            <span className="h-2 w-12 rounded-full bg-white" />
          </span>
          <span className="mt-1.5 flex gap-1 px-2">
            <span className="h-3 flex-1 rounded border border-ink" />
            <span className="h-3 flex-1 rounded border border-ink" />
            <span className="h-3 flex-1 rounded border border-ink" />
          </span>
        </span>
      )}
      {style === "SHOWCASE" && (
        <span className="flex h-full flex-col items-center gap-1 pt-1.5">
          <span className="size-4 rounded-full bg-accent-soft ring-1 ring-accent" />
          <span className="grid w-16 grid-cols-3 gap-0.5">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="h-2.5 rounded-sm bg-accent-soft" />
            ))}
          </span>
        </span>
      )}
    </span>
  );
}

export function PageCard({
  values,
  url,
  cover,
  gallery,
  defaults,
}: {
  values: Values;
  /** Each style's own sections, used when she switches style without having touched hers. */
  defaults: Record<PageStyle, SectionKey[]>;
  url: string;
  cover: string | null;
  gallery: string[];
}) {
  const t = useTranslations("pageSettings");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const ts = useTranslations("seoPage");
  const [state, submit] = useActionState<ActionState, FormData>(updatePageAction, null);
  const [style, setStyle] = useState<PageStyle>(values.pageStyle);
  const [font, setFont] = useState<PageFont>(values.pageFont);
  const [sections, setSections] = useState(values.sections);
  const [touched, setTouched] = useState(false);
  const all = values.sections.map((s) => s.key);

  const pickStyle = (next: PageStyle) => {
    setStyle(next);
    if (!touched) {
      const on = defaults[next];
      setSections([...on.map((key) => ({ key, on: true })), ...all.filter((k) => !on.includes(k)).map((key) => ({ key, on: false }))]);
    }
  };
  const chips = [...values.pageChips, ...Array(CHIPS_MAX).fill("")].slice(0, CHIPS_MAX);

  const move = (i: number, by: number) => {
    setTouched(true);
    setSections((list) => {
      const next = [...list];
      const [item] = next.splice(i, 1);
      next.splice(i + by, 0, item);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-ink-soft">{t("intro")}</p>
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">
          {t("view")} <Icon name="eye" className="size-4" />
        </a>
      </div>

      <form action={submit} className="space-y-6">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">{t("style")}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PAGE_STYLES.map((s) => (
              <label
                key={s}
                className={cn(
                  "cursor-pointer rounded-[var(--radius-md)] border-2 bg-surface p-2 transition-colors",
                  style === s ? "border-ink" : "border-line hover:border-line-strong",
                )}
              >
                <input type="radio" name="pageStyle" value={s} checked={style === s} onChange={() => pickStyle(s)} className="sr-only" />
                <Thumb style={s} />
                <span className="mt-1.5 block text-sm font-semibold text-ink">{t(`style${s}`)}</span>
                <span className="block text-xs leading-snug text-muted">{t(`styleHint${s}`)}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{t("colorHint")}</p>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">{t("font")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {PAGE_FONTS.map((f) => (
              <label
                key={f}
                className={cn(
                  "cursor-pointer rounded-[var(--radius-md)] border-2 bg-surface px-2 py-3 text-center",
                  font === f ? "border-ink" : "border-line hover:border-line-strong",
                )}
              >
                <input type="radio" name="pageFont" value={f} checked={font === f} onChange={() => setFont(f)} className="sr-only" />
                <span className="block text-2xl font-bold leading-none text-ink" style={{ fontFamily: FONT_FAMILY[f] }}>
                  Aa
                </span>
                <span className="mt-1 block text-xs text-ink-soft">{t(`font${f}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {style === "CLASSIC" && <p className="rounded-[var(--radius-md)] bg-sunken p-3 text-xs text-ink-soft">{t("classicNote")}</p>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("tagline")} hint={t("taglineHint")} className="sm:col-span-2">
            <Input name="pageTagline" maxLength={120} defaultValue={values.pageTagline} placeholder={t("taglinePlaceholder")} />
          </Field>
          <Field label={t("notice")} hint={t("noticeHint")}>
            <Input name="pageNotice" maxLength={100} defaultValue={values.pageNotice} placeholder={t("noticePlaceholder")} />
          </Field>
          <Field label={t("instagram")} error={state?.error === "instagram" ? ts("badInstagram") : undefined}>
            <Input name="instagram" maxLength={60} defaultValue={values.instagram} placeholder="@tunegocio" autoCapitalize="none" />
          </Field>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-ink">{t("chips")}</legend>
          <p className="mb-2 text-xs text-muted">{t("chipsHint")}</p>
          <div className="grid grid-cols-2 gap-2">
            {chips.map((chip, i) => (
              <Input key={i} name="chip" maxLength={28} defaultValue={chip} aria-label={`${t("chips")} ${i + 1}`} />
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("quote")} className="sm:col-span-2">
            <Textarea name="pageQuote" rows={2} maxLength={200} defaultValue={values.pageQuote} placeholder={t("quotePlaceholder")} />
          </Field>
          <Field label={t("quoteBy")}>
            <Input name="pageQuoteBy" maxLength={40} defaultValue={values.pageQuoteBy} />
          </Field>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-ink">{t("sections")}</legend>
          <p className="mb-2 text-xs text-muted">{t("sectionsHint")}</p>
          <ul className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-surface">
            {sections.map((s, i) => (
              <li key={s.key} className="flex items-center gap-2 px-3 py-1.5">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5">
                  <input
                    type="checkbox"
                    name="section"
                    value={s.key}
                    checked={s.on}
                    onChange={() => {
                      setTouched(true);
                      setSections((list) => list.map((x) => (x.key === s.key ? { ...x, on: !x.on } : x)));
                    }}
                    className="size-5 shrink-0 accent-[var(--color-accent)]"
                  />
                  <span className="min-w-0 truncate text-sm text-ink">{t(`section${s.key}`)}</span>
                </label>
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`${t("up")}: ${t(`section${s.key}`)}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-sunken disabled:opacity-30"
                >
                  <Icon name="arrowUp" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === sections.length - 1}
                  aria-label={`${t("down")}: ${t(`section${s.key}`)}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-sunken disabled:opacity-30"
                >
                  <Icon name="arrowDown" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </fieldset>

        <div className="flex items-center gap-3">
          <SubmitButton pendingLabel={tc("saving")}>{tc("save")}</SubmitButton>
          {state?.ok && <span className="text-sm text-positive">{tc("saved")}</span>}
          {state?.error && state.error !== "instagram" && <span className="text-sm text-critical">{te("generic")}</span>}
        </div>
      </form>

      <Photos cover={cover} gallery={gallery} />
    </div>
  );
}

/** Cover and gallery, each saved the moment it is picked. */
function Photos({ cover, gallery }: { cover: string | null; gallery: string[] }) {
  const t = useTranslations("pageSettings");
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();

  const upload = (kind: "COVER" | "GALLERY", file: File | undefined) => {
    if (!file) return;
    setError(undefined);
    start(async () => {
      try {
        const blob = await shrinkPagePhoto(file);
        const form = new FormData();
        form.set("kind", kind);
        form.set("image", blob, "photo.jpg");
        const result = await addPageImageAction(form);
        if (result.error) setError(t(result.error as "photoInvalid"));
      } catch {
        setError(t("photoInvalid"));
      }
    });
  };

  const remove = (url: string) =>
    start(async () => {
      const form = new FormData();
      form.set("id", url.split("/").pop() ?? "");
      await removePageImageAction(form);
    });

  const picker = (kind: "COVER" | "GALLERY", label: string, className: string) => (
    <label className={cn("flex cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-2 border-dashed border-line-strong text-sm font-medium text-ink-soft hover:bg-sunken", className)}>
      {busy ? <Spinner size={16} /> : <Icon name="plus" className="size-4" />}
      {label}
      <input
        type="file"
        accept={PHOTO_ACCEPT}
        className="sr-only"
        disabled={busy}
        onChange={(event) => {
          upload(kind, event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </label>
  );

  const removeButton = (url: string) => (
    <button
      type="button"
      onClick={() => remove(url)}
      disabled={busy}
      aria-label={t("remove")}
      className="absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-ink/70 text-white hover:bg-ink"
    >
      <Icon name="x" className="size-4" />
    </button>
  );

  return (
    <div className="space-y-5 border-t border-line pt-5">
      <div>
        <p className="text-sm font-medium text-ink">{t("cover")}</p>
        <p className="mb-2 text-xs text-muted">{t("coverHint")}</p>
        {cover ? (
          <div className="relative overflow-hidden rounded-[var(--radius-md)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover} alt="" className="aspect-[16/7] w-full object-cover" />
            {removeButton(cover)}
          </div>
        ) : (
          picker("COVER", t("addPhoto"), "aspect-[16/7] w-full")
        )}
      </div>
      <div>
        <p className="text-sm font-medium text-ink">{t("gallery")}</p>
        <p className="mb-2 text-xs text-muted">{t("galleryHint")}</p>
        <ul className="grid grid-cols-3 gap-2">
          {gallery.map((url) => (
            <li key={url} className="relative aspect-square overflow-hidden rounded-[var(--radius-md)] bg-sunken">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="size-full object-cover" />
              {removeButton(url)}
            </li>
          ))}
          {gallery.length < GALLERY_MAX && <li>{picker("GALLERY", t("addPhoto"), "aspect-square w-full text-center text-xs")}</li>}
        </ul>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
    </div>
  );
}
