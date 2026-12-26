import { ArrowLeft } from "lucide-react";
import { DomtyBar } from "@/components/domty-logo";
import { ProductIcon, productCode } from "@/components/product-icon";
import { getDatasets } from "@/lib/datasets";
import { officeLine } from "@/lib/labels";

export default function Home() {
  const datasets = getDatasets();
  return (
    <main className="h-dvh overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col px-6 py-16">
        <DomtyBar caption="خرائط خطوط التوزيع" className="mb-10 rounded-2xl px-5 py-4 [&_img]:h-8" />
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">خرائط خطوط التوزيع</h1>
          <p className="mt-1 text-sm text-muted-foreground">اختر اللوحة اللي عايز تفتحها</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {datasets.map((d) => (
            <li key={d.slug}>
              {/* Plain <a>: a full load suits the map page and avoids RSC prefetch of the dynamic segment in static export. */}
              <a
                href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/${d.slug}/`}
                className="group flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-lg hover:shadow-brand/10"
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-9 place-items-center rounded-lg bg-brand/15 text-brand">
                    <ProductIcon code={productCode(d.layer, d.product_code)} className="size-[18px]" />
                  </span>
                  <ArrowLeft className="size-4 text-muted-foreground transition-transform group-hover:-translate-x-1" />
                </div>
                <div>
                  <p className="text-lg font-bold">{d.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {d.count} خط · {officeLine(d.office, d.region, d.office_count)}
                  </p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
