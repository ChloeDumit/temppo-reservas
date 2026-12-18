import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { FLAG_KEYS, FLAGS, flagModes } from "@/lib/flags";
import { setFlagModeAction } from "../actions";

/**
 * Every feature flag: who has it (nobody, the chosen businesses, everyone),
 * and which businesses are chosen. Choosing one is done on its page.
 */

const MODES = [
  { mode: "OFF", label: "Nadie" },
  { mode: "SOME", label: "Elegidos" },
  { mode: "ALL", label: "Todos" },
] as const;

export default async function AdminFlagsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePlatformAdmin();

  const [modes, rows, chosen] = await Promise.all([
    flagModes(),
    db.featureFlag.findMany(),
    db.studio.findMany({
      where: { extras: { hasSome: FLAG_KEYS } },
      select: { id: true, name: true, extras: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const meta = new Map(rows.map((r) => [r.key, r]));
  const fmt = new Intl.DateTimeFormat("es-UY", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Montevideo" });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Funciones</h1>
      <p className="mt-1 text-sm text-white/50">
        Prendé una función para nadie, para los negocios que elijas o para todos. Los negocios se eligen en su ficha,
        sección Funciones. Los cambios se ven al instante.
      </p>

      <ul className="mt-5 space-y-4">
        {FLAG_KEYS.map((key) => {
          const flag = FLAGS[key];
          const mode = modes[key];
          const row = meta.get(key);
          const list = chosen.filter((s) => s.extras.includes(key));
          return (
            <li key={key} className="rounded-[var(--radius-lg)] border border-white/10 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold">{flag.label}</h2>
                  <p className="mt-1 text-sm text-white/50">{flag.description}</p>
                  <p className="mt-1 font-mono text-xs text-white/30">
                    {key}
                    {row?.updatedBy ? ` · ${row.updatedBy}, ${fmt.format(row.updatedAt)}` : " · valor por defecto"}
                  </p>
                </div>
                <div className="flex shrink-0 rounded-[var(--radius-pill)] bg-white/5 p-1">
                  {MODES.map((m) => (
                    <form key={m.mode} action={setFlagModeAction}>
                      <input type="hidden" name="key" value={key} />
                      <input type="hidden" name="mode" value={m.mode} />
                      <input type="hidden" name="returnTo" value="/admin/flags" />
                      <button
                        type="submit"
                        disabled={mode === m.mode}
                        className={
                          mode === m.mode
                            ? "rounded-[var(--radius-pill)] bg-white px-3 py-1.5 text-sm font-medium text-ink"
                            : "rounded-[var(--radius-pill)] px-3 py-1.5 text-sm text-white/60 hover:text-white"
                        }
                      >
                        {m.label}
                      </button>
                    </form>
                  ))}
                </div>
              </div>
              <div className="mt-3 text-sm">
                {mode === "SOME" ? (
                  list.length ? (
                    <p className="text-white/70">
                      Activa para:{" "}
                      {list.map((s, i) => (
                        <span key={s.id}>
                          {i > 0 && ", "}
                          <Link href={`/admin/studios/${s.id}`} className="underline underline-offset-4">
                            {s.name}
                          </Link>
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p className="text-white/40">Todavía ningún negocio elegido.</p>
                  )
                ) : (
                  <p className={mode === "ALL" ? "text-emerald-300" : "text-white/40"}>
                    {mode === "ALL" ? "Activa para todos los negocios." : "Apagada para todos."}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
