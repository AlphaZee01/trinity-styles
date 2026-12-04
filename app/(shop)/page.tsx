import Link from "next/link";
import { HomeHero } from "@/components/shop/home-hero";
import { ProductOrbit, type OrbitProduct } from "@/components/shop/product-orbit";
import { RunwayLookbook, type RunwayLook } from "@/components/shop/runway-lookbook";
import { EmptyState } from "@/components/states";
import { listProducts } from "@/lib/products";
import { getResolvedTryOnSettings, isTryOnAiConfigured } from "@/lib/try-on-settings";
import type { ProductWithVariants } from "@/lib/types";

function heroSlides(catalog: ProductWithVariants[]) {
  const urls: string[] = [];
  for (const product of catalog) {
    const src = product.images[0];
    if (!src || urls.includes(src)) continue;
    urls.push(src);
    if (urls.length >= 5) break;
  }
  return urls;
}

function toRunwayLook(product: ProductWithVariants): RunwayLook {
  const variant = product.product_variants.find((item) => item.stock > 0) ?? product.product_variants[0];
  const price = variant ? (variant.price_override ?? product.base_price) : product.base_price;
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    image: product.images[0] ?? null,
    price,
    compareAt: price < product.base_price ? product.base_price : null,
    category: product.category,
    variantId: variant?.id ?? null,
    size: variant?.size ?? "",
    color: variant?.color ?? "",
    inStock: (variant?.stock ?? 0) > 0,
  };
}

function toOrbitProduct(product: ProductWithVariants): OrbitProduct {
  const prices = product.product_variants.map((variant) => variant.price_override ?? product.base_price);
  const price = Math.min(...prices, product.base_price);
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    image: product.images[0] ?? null,
    price,
    compareAt: price < product.base_price ? product.base_price : null,
    category: product.category,
  };
}

const audiences = [
  { id: "all", label: "All", href: "/" },
  { id: "women", label: "Women", href: "/?tab=women" },
  { id: "men", label: "Men", href: "/?tab=men" },
  { id: "new", label: "New In", href: "/?tab=new" },
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const audience = tab === "women" || tab === "men" || tab === "new" ? tab : "all";
  const [catalog, newest, tryOnSettings, tryOnReady] = await Promise.all([
    listProducts(),
    listProducts({ audience: "new" }),
    getResolvedTryOnSettings(),
    isTryOnAiConfigured(),
  ]);
  const tryOnEnabled = tryOnReady || (process.env.NODE_ENV !== "production" && tryOnSettings.useStubWhenUnconfigured);
  const slides = heroSlides(catalog);
  const orbitProducts = catalog.map(toOrbitProduct);
  const products =
    audience === "women"
      ? catalog.filter((product) => product.gender !== "men")
      : audience === "men"
        ? catalog.filter((product) => product.gender !== "women")
        : audience === "new"
          ? [...catalog].sort((a, b) => b.created_at.localeCompare(a.created_at))
          : catalog;

  return (
    <div className="space-y-10">
      <HomeHero slides={slides} />

      <ProductOrbit products={orbitProducts} />

      <section className="space-y-4" aria-labelledby="all-products-heading">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {products.length === 0 ? (
            <h2 id="all-products-heading" className="mr-auto font-heading text-2xl tracking-tight">
              All products
            </h2>
          ) : null}
          <div className="flex flex-wrap gap-2" aria-label="Filter products">
            {audiences.map((item) => {
              const active = item.id === audience;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  scroll={false}
                  aria-current={active ? "page" : undefined}
                  className={`press flex h-10 items-center rounded-full px-4 text-sm ${
                    active ? "bg-primary text-primary-foreground" : "glass text-muted-foreground"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
        {products.length === 0 ? (
          <EmptyState
            title="Nothing in this selection"
            description="Try All to see the full collection. A very long product name would still wrap in the runway and on each piece."
          />
        ) : (
          <RunwayLookbook
            key={audience}
            looks={products.map(toRunwayLook)}
            products={products}
            tryOnEnabled={tryOnEnabled}
            newIds={audience === "new" ? newest.map((product) => product.id) : []}
          />
        )}
      </section>
    </div>
  );
}
