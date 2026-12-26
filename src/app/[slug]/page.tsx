import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard/dashboard";
import { getDataset, getDatasets } from "@/lib/datasets";

export const dynamicParams = false;

export function generateStaticParams() {
  return getDatasets().map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const d = getDataset(slug);
  return d ? { title: d.title, description: `خريطة تفاعلية لـ ${d.count} خط توزيع — ${d.title}` } : {};
}

export default async function Page({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const meta = getDataset(slug);
  if (!meta) notFound();
  return (
    <Suspense>
      <Dashboard meta={meta} />
    </Suspense>
  );
}
