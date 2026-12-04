"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { OfferPrice } from "@/components/product/offer-price";
import { openProduct } from "@/components/product/product-photo";
import { WishlistButton } from "@/components/product/wishlist-button";
import { TryOnPanel } from "@/components/try-on/try-on-panel";
import { formatGhs } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/types";
import { useCart } from "@/store/cart";
import { toast } from "sonner";

const styles = {
  root: "runway-root",
  shell: "runway-shell",
  stage: "runway-stage",
  line: "runway-line",
  model: "runway-model",
  photo: "runway-photo",
  fallback: "runway-fallback",
  intro: "runway-intro",
  tag: "runway-tag",
  look: "runway-look",
  win: "runway-win",
  roll: "runway-roll",
  actions: "runway-actions",
  become: "runway-become",
  view: "runway-view",
  ring: "runway-ring",
  ringShow: "runway-ring-show",
  ringDrag: "runway-ring-drag",
  priceTag: "runway-price-tag",
  eyebrow: "runway-eyebrow",
  piece: "runway-piece",
  price: "runway-price",
  rail: "runway-rail",
  card: "runway-card",
  alt: "runway-alt",
  shot: "runway-shot",
  meta: "runway-meta",
  add: "runway-add",
  sr: "runway-sr",
} as const;

export type RunwayLook = {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  price: number;
  compareAt: number | null;
  category: string;
  variantId: string | null;
  size: string;
  color: string;
  inStock: boolean;
};

// Depth stops from d = -1 (leaving past the rail) to d = 5 (arriving out of the haze).
const KX = [1.2, 0.744, 0.496, 0.346, 0.235, 0.15, 0.085];
const KF = [1.2, 0.96, 0.847, 0.774, 0.721, 0.686, 0.66];
const KH = [1.18, 0.832, 0.574, 0.436, 0.334, 0.258, 0.19];
// Phone line: the front look stays fully inside the band between the title and the controls.
const KX_M = [1.28, 0.58, 0.36, 0.22, 0.13, 0.07, 0.02];
const KF_M = [1.02, 0.82, 0.72, 0.64, 0.58, 0.53, 0.48];
const KH_M = [0.92, 0.72, 0.5, 0.36, 0.26, 0.19, 0.14];
const KB = [0, 0, 1.5, 4, 8, 12, 17];
const KO = [1, 1, 1, 1, 0.86, 0.5, 0];
const FIGURE = 0.46;

const wrap = (x: number, n: number) => ((x % n) + n) % n;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const RUNWAY_KEY = "trinity-styles-runway";

function savedLookIndex(looks: RunwayLook[]) {
  if (typeof window === "undefined" || looks.length === 0) return 0;
  try {
    const raw = sessionStorage.getItem(RUNWAY_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { slug?: string };
    const index = looks.findIndex((look) => look.slug === parsed.slug);
    return index >= 0 ? index : 0;
  } catch {
    return 0;
  }
}

function rememberLook(slug: string | undefined) {
  if (!slug) return;
  try {
    sessionStorage.setItem(RUNWAY_KEY, JSON.stringify({ slug }));
  } catch {
    /* storage can be blocked */
  }
}

export function RunwayLookbook({
  looks,
  products,
  tryOnEnabled = true,
  newIds = [],
}: {
  looks: RunwayLook[];
  products: ProductWithVariants[];
  tryOnEnabled?: boolean;
  newIds?: string[];
}) {
  const count = looks.length;
  const looksRef = useRef(looks);
  looksRef.current = looks;
  const router = useRouter();
  const stageRef = useRef<HTMLElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<(node: HTMLElement | null, slug: string, href?: string) => void>(() => {});
  openRef.current = (node, slug, href) => openProduct(router, node, slug, href);
  const railRef = useRef<HTMLElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLSpanElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<string[]>(Array.from({ length: count }, () => ""));
  const opacityRef = useRef<string[]>(Array.from({ length: count }, () => ""));
  const [front, setFront] = useState(0);
  const [tryOnId, setTryOnId] = useState<string | null>(null);
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const frontLook = looks[front] ?? looks[0];
  const fresh = new Set(newIds);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const line = lineRef.current;
    const rail = railRef.current;
    const ring = ringRef.current;
    const roll = rollRef.current;
    if (!stage || !line || !rail || !ring || !roll || count < 1) return;
    const models = Array.from(stage.querySelectorAll<HTMLDivElement>("[data-look]"));
    const cards = Array.from(rail.querySelectorAll<HTMLElement>(`.${CSS.escape(styles.card)}`));

    const calmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let calm = calmQuery.matches;
    let W = 0;
    let H = 0;
    let base = 0;
    let cardS = 0;
    let side = false;
    let dirty = true;
    let last = 0;
    let mx = 0;
    let my = 0;
    let cx = 0;
    let cy = 0;
    let down = false;
    let captured = false;
    let sx = 0;
    let sy = 0;
    let st = 0;
    let moved = 0;
    let wheelT = 0;
    let raf = 0;
    const start = savedLookIndex(looksRef.current);
    let p = start;
    let target = start;
    let shown = start;
    if (start !== 0) setFront(start);

    const pull = () => Math.max(150, W * 0.2);

    const size = () => {
      side = window.innerWidth <= 820;
      W = line.clientWidth;
      H = line.clientHeight;
      base = H * 1.2;
      const width = base * (side ? 0.72 : FIGURE);
      models.forEach((model) => {
        model.style.width = `${width}px`;
        model.style.height = `${base}px`;
      });
      cardS = side ? 160 : rail.clientHeight / 3;
      cards.forEach((card) => {
        card.style.height = side ? "100%" : `${cardS}px`;
        card.style.width = side ? "160px" : "100%";
      });
      dirty = true;
    };

    const paint = () => {
      if (base <= 0 || H <= 0) return;
      let nearest = 0;
      let nearestAbs = Infinity;
      models.forEach((model, i) => {
        let d = wrap(i - p, count);
        if (d > count - 1) d -= count;
        if (Math.abs(d) < nearestAbs) {
          nearestAbs = Math.abs(d);
          nearest = i;
        }
        const k = clamp(d + 1, 0, 6);
        const a = Math.floor(k);
        const b = Math.min(6, a + 1);
        const t = k - a;
        const mix = (stops: number[]) => stops[a] + (stops[b] - stops[a]) * t;
        const kx = side ? KX_M : KX;
        const kf = side ? KF_M : KF;
        const kh = side ? KH_M : KH;
        const figure = side ? 0.72 : FIGURE;
        const h = mix(kh) * H;
        const s = h / base;
        const w = h * figure;
        const x = mix(kx) * W - w / 2;
        const y = mix(kf) * H - h;
        model.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
        const blur = mix(KB) / s;
        const filter = blur < 0.2 ? "none" : `blur(${blur.toFixed(1)}px)`;
        const opacity = mix(KO).toFixed(3);
        if (filter !== filterRef.current[i]) {
          filterRef.current[i] = filter;
          model.style.filter = filter;
        }
        if (opacity !== opacityRef.current[i]) {
          opacityRef.current[i] = opacity;
          model.style.opacity = opacity;
        }
        model.style.zIndex = String(100 - Math.round(d * 10));
        if (i === nearest && tagRef.current) {
          const tag = tagRef.current;
          const stageW = stage.clientWidth;
          const maxX = Math.max(12, stageW - tag.offsetWidth - 12);
          const feet = line.offsetTop + y + h;
          const reserve = side ? 96 : 12;
          const maxY = Math.max(12, stage.clientHeight - tag.offsetHeight - reserve);
          const tagX = side
            ? clamp(line.offsetLeft + x + w / 2 - tag.offsetWidth / 2, 12, maxX)
            : clamp(line.offsetLeft + x + w * 0.62, 12, maxX);
          const tagY = side ? clamp(feet + 8, 12, maxY) : clamp(line.offsetTop + y + h * 0.28, 12, maxY);
          tag.style.transform = `translate3d(${tagX.toFixed(1)}px,${tagY.toFixed(1)}px,0)`;
          tag.style.opacity = mix(KO) < 0.2 ? "0" : "1";
        }
      });

      const all = cardS * count;
      cards.forEach((card, i) => {
        if (all <= 0) return;
        let y = count === 1 ? 0 : wrap(i * cardS - p * cardS, all);
        if (y > all - cardS) y -= all;
        card.style.transform = side ? `translate3d(${y.toFixed(1)}px,0,0)` : `translate3d(0,${y.toFixed(1)}px,0)`;
      });

      const digit = roll.firstElementChild as HTMLElement | null;
      const lineH = digit?.offsetHeight ?? 0;
      roll.style.transform = `translate3d(0,${(-wrap(p, count) * lineH).toFixed(1)}px,0)`;
      if (nearest !== shown) {
        shown = nearest;
        setFront(nearest);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(50, now - last) || 16;
      last = now;
      const was = p;
      if (calm) p = target;
      else p += (target - p) * (1 - Math.exp(-dt * 0.0072));
      if (Math.abs(target - p) < 0.0004) p = target;
      if (p !== was || dirty) {
        dirty = false;
        paint();
      }
      cx += (mx - cx) * 0.32;
      cy += (my - cy) * 0.32;
      ring.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
      raf = requestAnimationFrame(frame);
    };

    const onEnter = (event: PointerEvent) => {
      if (event.pointerType === "mouse") ring.classList.add(styles.ringShow);
    };
    const onLeave = () => ring.classList.remove(styles.ringShow);
    const onMove = (event: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      mx = event.clientX - rect.left;
      my = event.clientY - rect.top;
      if (!down) return;
      const dx = event.clientX - sx;
      const dy = event.clientY - sy;
      if (!captured) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          down = false;
          return;
        }
        try {
          if (!stage.hasPointerCapture(event.pointerId)) stage.setPointerCapture(event.pointerId);
        } catch {
          /* The finger is still over the runway. */
        }
        captured = true;
        ring.classList.add(styles.ringDrag);
      }
      moved = Math.max(moved, Math.abs(dx));
      target = st + dx / pull();
    };
    const onDown = (event: PointerEvent) => {
      const node = event.target instanceof Element ? event.target : null;
      if (node?.closest("a,button")) return;
      down = true;
      captured = false;
      sx = event.clientX;
      sy = event.clientY;
      st = target;
      moved = 0;
    };
    const release = (event: PointerEvent) => {
      if (!down) return;
      down = false;
      ring.classList.remove(styles.ringDrag);
      if (moved < 6) {
        const hit = document.elementsFromPoint(event.clientX, event.clientY).find((node) => {
          return node instanceof HTMLElement && node.dataset.look != null;
        });
        if (hit instanceof HTMLElement && hit.dataset.look != null) {
          let d = wrap(Number(hit.dataset.look) - target, count);
          d = Math.round(d);
          if (d > 0 && d < count) target = Math.round(target) + d;
          else if (hit.dataset.slug) openRef.current(hit, hit.dataset.slug);
        }
      } else target = Math.round(target);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      target += clamp(event.deltaY + event.deltaX, -120, 120) / 420;
      window.clearTimeout(wheelT);
      wheelT = window.setTimeout(() => {
        target = Math.round(target);
      }, 150);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        target = Math.round(target) + 1;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        target = Math.round(target) - 1;
      }
    };
    const onCalm = () => {
      calm = calmQuery.matches;
    };

    size();
    paint();
    raf = requestAnimationFrame(frame);
    window.addEventListener("resize", size);
    calmQuery.addEventListener("change", onCalm);
    stage.addEventListener("pointerenter", onEnter);
    stage.addEventListener("pointerleave", onLeave);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("keydown", onKey);

    return () => {
      rememberLook(looksRef.current[shown]?.slug);
      cancelAnimationFrame(raf);
      window.clearTimeout(wheelT);
      window.removeEventListener("resize", size);
      calmQuery.removeEventListener("change", onCalm);
      stage.removeEventListener("pointerenter", onEnter);
      stage.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointerup", release);
      stage.removeEventListener("pointercancel", release);
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("keydown", onKey);
    };
  }, [count]);

  function addLook(look: RunwayLook) {
    if (!look.variantId || !look.inStock) return "unavailable" as const;
    const cart = useCart.getState();
    if (cart.items.some((item) => item.variantId === look.variantId)) {
      toast.success("Already in your bag", { description: `${look.name} · ${look.size}, ${look.color}` });
      return "already" as const;
    }
    cart.addItem({
      variantId: look.variantId,
      productId: look.id,
      name: look.name,
      slug: look.slug,
      image: look.image,
      size: look.size,
      color: look.color,
      unitPrice: look.price,
      compareAt: look.compareAt,
    });
    toast.success("Added to bag", { description: `${look.name} · ${look.size}, ${look.color}` });
    return "added" as const;
  }

  function openTryOn() {
    if (!tryOnEnabled) {
      toast.error("Virtual try-on is not available right now.");
      return;
    }
    setTryOnId(frontLook.id);
    setTryOnOpen(true);
  }

  function grow(event: MouseEvent<HTMLAnchorElement>, slug: string, node: HTMLElement | null, href?: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openProduct(router, node, slug, href);
  }

  if (!frontLook) return null;
  const numbers = [...looks.map((_, index) => index + 1), 1];
  const tryOnProduct = products.find((product) => product.id === tryOnId) ?? null;
  const tryOnLook = looks.find((look) => look.id === tryOnId) ?? frontLook;

  return (
    <div className={styles.root}>
      <div className={styles.shell}>
        <section
          ref={stageRef}
          className={styles.stage}
          style={{ isolation: "isolate", zIndex: 0 }}
          tabIndex={0}
          aria-label="All products runway. Drag, scroll, or use the arrow keys to bring the next look forward."
        >
          <div ref={lineRef} className={styles.line} aria-hidden>
            {looks.map((look, index) => (
              <div key={look.id} className={styles.model} data-look={index} data-product-photo="" data-slug={look.slug}>
                {look.image ? (
                  <Image
                    src={look.image}
                    alt=""
                    fill
                    sizes="(max-width: 820px) 70vw, 40vw"
                    className={styles.photo}
                    draggable={false}
                    priority={index === 0}
                  />
                ) : (
                  <span className={styles.fallback}>{look.name}</span>
                )}
              </div>
            ))}
          </div>
          <div className={styles.intro}>
            <h2 id="all-products-heading">All products</h2>
            <p>Drag the line, or use the arrow keys. Each look steps forward with its price, and you can become the model.</p>
          </div>
          <div className={styles.tag}>
            <div className={styles.look}>
              <span>Look</span>
              <span className={styles.win}>
                <span ref={rollRef} className={styles.roll}>
                  {numbers.map((number, index) => (
                    <b key={`${number}-${index}`}>{String(number).padStart(2, "0")}</b>
                  ))}
                </span>
              </span>
            </div>
            <div className={styles.actions}>
              <button type="button" className={`press cta-premium ${styles.become}`} onClick={openTryOn}>
                Become the model
              </button>
              <Link
                className={styles.view}
                href={`/product/${frontLook.slug}`}
                onClick={(event) => {
                  const node = lineRef.current?.querySelector<HTMLElement>(`[data-look="${front}"]`) ?? null;
                  grow(event, frontLook.slug, node);
                }}
              >
                Shop the look
              </Link>
            </div>
          </div>
          <div ref={tagRef} className={`glass ${styles.priceTag}`}>
            {fresh.has(frontLook.id) ? <p className={styles.eyebrow}>New</p> : null}
            <p className={styles.piece}>{frontLook.name}</p>
            <div className={styles.price}>
              <OfferPrice price={frontLook.price} compareAt={frontLook.compareAt} saleClassName="text-primary" />
            </div>
          </div>
          <p className={styles.sr} aria-live="polite">
            {`Look ${String(front + 1).padStart(2, "0")}, ${frontLook.name}, ${formatGhs(frontLook.price)}`}
          </p>
          <div ref={ringRef} className={styles.ring} />
        </section>
        <aside ref={railRef} className={styles.rail} aria-label="Pieces in this line">
          {looks.map((look, index) => (
            <article key={look.id} className={`${styles.card} ${index % 2 ? styles.alt : ""}`}>
              <WishlistButton productId={look.id} productName={look.name} appearance="rail" />
              <span className={styles.shot} data-product-photo="" data-slug={look.slug}>
                {look.image ? (
                  <Image src={look.image} alt="" fill sizes="180px" />
                ) : (
                  <span className={styles.fallback}>{look.name}</span>
                )}
              </span>
              <div className={styles.meta}>
                <h3>
                  <Link
                    href={`/product/${look.slug}`}
                    onClick={(event) => {
                      const node = event.currentTarget.closest("article")?.querySelector<HTMLElement>("[data-product-photo]") ?? null;
                      grow(event, look.slug, node);
                    }}
                  >
                    {look.name}
                  </Link>
                </h3>
                <span>{formatGhs(look.price)}</span>
                <button
                  type="button"
                  className={styles.add}
                  aria-label={look.inStock ? `Add ${look.name} to bag` : `${look.name} is out of stock`}
                  disabled={!look.inStock || !look.variantId}
                  onClick={() => addLook(look)}
                />
              </div>
            </article>
          ))}
        </aside>
      </div>
      {tryOnProduct ? (
        <TryOnPanel
          key={tryOnProduct.id}
          product={tryOnProduct}
          open={tryOnOpen}
          onOpenChange={setTryOnOpen}
          onAddToBag={() => addLook(tryOnLook)}
        />
      ) : null}
    </div>
  );
}
