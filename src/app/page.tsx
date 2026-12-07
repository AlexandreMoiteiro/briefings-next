import Link from "next/link";
import { navigationItems } from "@/lib/navigation";

type NavItem = (typeof navigationItems)[number];

function ToolCard({ item, index }: { item: NavItem; index?: number }) {
  return (
    <Link
      href={item.href}
      className="group block h-full rounded-2xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-400 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            {typeof index === "number" ? (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950 text-xs font-semibold text-white">
                {index}
              </span>
            ) : null}
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
              {item.eyebrow}
            </p>
          </div>
          <h2 className="mt-3 text-xl font-semibold tracking-tight text-zinc-950">
            {item.title}
          </h2>
        </div>
        <span className="text-lg text-zinc-300 transition group-hover:translate-x-1 group-hover:text-zinc-950">
          →
        </span>
      </div>
      <p className="mt-3 text-sm leading-6 text-zinc-600">{item.description}</p>
    </Link>
  );
}

export default function HomePage() {
  const flightTools = navigationItems.filter((item) => item.group === "workflow");
  const mapTools = navigationItems.filter((item) => item.group === "utility" && item.href !== "/meteorology");
  const meteorology = navigationItems.find((item) => item.href === "/meteorology");

  return (
    <div className="space-y-8">
      <header className="border-b border-zinc-200 pb-6">
        <p className="text-sm font-semibold text-zinc-500">Flight preparation</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-zinc-950 md:text-5xl">
          Briefings
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-zinc-600 sm:text-lg">
          Briefing, navigation, aircraft performance and map tools.
        </p>
      </header>

      <section>
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-400">
            Flight workflow
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {flightTools.map((item, index) => (
            <ToolCard key={item.href} item={item} index={index + 1} />
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-400">
            Maps &amp; tools
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {mapTools.map((item) => (
            <ToolCard key={item.href} item={item} />
          ))}
          {meteorology ? <ToolCard item={meteorology} /> : null}
        </div>
      </section>
    </div>
  );
}
