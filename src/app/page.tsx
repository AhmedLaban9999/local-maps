import { ArrowLeft } from "lucide-react";
import { DomtyBar } from "@/components/domty-logo";
import { ProductIcon, productCode } from "@/components/product-icon";
import { getDatasets } from "@/lib/datasets";
import { fmtNum, metaSubtitle } from "@/lib/labels";
import type { DatasetMeta } from "@/lib/types";

// Section order on the index page, by product.
const ORDER = ["BK", "TP", "FR", "JU"];

export default function Home() {
  const datasets = getDatasets();
  const groups = new Map<string, DatasetMeta[]>();
  for (const d of datasets) {
    const key = productCode(d.layer, d.product_code);
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  const sections = [...groups.entries()].sort(
    ([a], [b]) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99),
  );

  return (
    <main className="h-dvh overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-4xl flex-col px-6 py-16">
        <DomtyBar caption="خرائط خطوط التوزيع" className="mb-10 rounded-2xl px-5 py-4 [&_img]:h-8" />
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight">خرائط خطوط التوزيع</h1>
          <p className="mt-1 text-sm text-muted-foreground">اختر اللوحة اللي عايز تفتحها</p>
        </div>

        <div className="space-y-10">
          {sections.map(([code, items]) => (
            <section key={code} aria-labelledby={`sec-${code}`}>
              <h2 id={`sec-${code}`} className="mb-3 flex items-center gap-2 text-sm font-bold text-muted-foreground">
                <ProductIcon code={code} className="size-4 text-brand" />
                {items[0].product}
                <span className="tabular rounded-full bg-muted px-2 py-0.5 text-[11px]">{fmtNum(items.length)}</span>
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((d) => (
                  <li key={d.slug}>
                    {/* Plain <a>: a full load suits the map page and avoids RSC prefetch of the dynamic segment in static export. */}
                    <a
                      href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/${d.slug}/`}
                      className="group flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-lg hover:shadow-brand/10"
                    >
                      <div className="flex items-center justify-between">
                        <span className="grid size-9 place-items-center rounded-lg bg-brand/15 text-brand">
                          <ProductIcon code={code} className="size-[18px]" />
                        </span>
                        <ArrowLeft className="size-4 text-muted-foreground transition-transform group-hover:-translate-x-1" />
                      </div>
                      <div>
                        <p className="text-lg font-bold">{d.title}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {fmtNum(d.count)} خط · {metaSubtitle(d)}
                        </p>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
