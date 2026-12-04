"use client";

import { useRouter } from "next/navigation";
import { useRef, ViewTransition, type MouseEvent, type ReactNode } from "react";

export function productPhotoName(slug: string) {
  return `product-${slug}`;
}

type ProductRouter = {
  push: (href: string) => void;
  back: () => void;
  prefetch: (href: string) => void;
};

const MORPH_KEY = "trinity-styles-morph";

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function morphSource(node: HTMLElement) {
  if (node.dataset.look != null) return "runway";
  if (node.classList.contains("runway-shot")) return "rail";
  return "photo";
}

function rememberMorph(slug: string, node: HTMLElement) {
  try {
    sessionStorage.setItem(MORPH_KEY, JSON.stringify({ slug, source: morphSource(node) }));
  } catch {
    /* storage can be blocked */
  }
}

function rememberedSource(slug: string) {
  try {
    const raw = sessionStorage.getItem(MORPH_KEY);
    if (!raw) return "runway";
    const parsed = JSON.parse(raw) as { slug?: string; source?: string };
    return parsed.slug === slug ? parsed.source ?? "runway" : "runway";
  } catch {
    return "runway";
  }
}

function morphDestinationReady(name: string) {
  for (const element of document.querySelectorAll<HTMLElement>("[data-product-destination]")) {
    const assigned = element.style.viewTransitionName || getComputedStyle(element).viewTransitionName;
    if (assigned === name) return true;
  }
  return false;
}

function landingPhoto(slug: string, source: string) {
  const photos = [...document.querySelectorAll<HTMLElement>("[data-product-photo]")].filter(
    (element) => element.dataset.slug === slug && !element.hasAttribute("data-product-destination"),
  );
  const match =
    source === "runway"
      ? photos.find((element) => element.dataset.look != null)
      : source === "rail"
        ? photos.find((element) => element.classList.contains("runway-shot"))
        : photos.find((element) => element.dataset.look == null && !element.classList.contains("runway-shot"));
  return match ?? photos[0] ?? null;
}

function runMorph(go: () => void, settle: () => boolean) {
  const start = document.startViewTransition?.bind(document);
  if (!start || reducedMotion()) {
    go();
    return;
  }

  const native = document.startViewTransition.bind(document);
  document.startViewTransition = ((update: unknown) => {
    const callback = typeof update === "function" ? update : (update as { update?: () => unknown }).update;
    const result = callback?.();
    const done = Promise.resolve(result).then(
      () => undefined,
      () => undefined,
    );
    return {
      finished: done,
      ready: done,
      updateCallbackDone: done,
      skipTransition: () => {},
    };
  }) as typeof document.startViewTransition;

  const restore = () => {
    document.startViewTransition = native;
  };
  let started = false;
  let transition: ViewTransition;
  try {
    transition = native(() => {
      started = true;
      go();
      return new Promise<void>((resolve) => {
        const begun = performance.now();
        const tick = () => {
          if (settle() || performance.now() - begun > 5000) resolve();
          else setTimeout(tick, 32);
        };
        setTimeout(tick, 0);
      });
    });
  } catch {
    restore();
    if (!started) go();
    return;
  }
  transition.finished.then(restore, restore);
  transition.updateCallbackDone.then(
    () => undefined,
    () => undefined,
  );
}

function tagPhoto(node: HTMLElement, slug: string) {
  const name = productPhotoName(slug);
  document.querySelectorAll<HTMLElement>("[data-product-photo]").forEach((element) => {
    element.style.viewTransitionName = element === node ? name : "none";
  });
  node.style.viewTransitionClass = "morph";
}

/**
 * The gallery name is not in the document when navigation starts, so a view
 * transition taken immediately has nothing to land on. Hold the new snapshot
 * until that gallery exists, and ignore a second transition React starts
 * while this one is already running.
 */
export function openProduct(router: ProductRouter, node: HTMLElement | null, slug: string, href = `/product/${slug}`) {
  if (node) {
    rememberMorph(slug, node);
    // Runway and rail photos are not wrapped in React ViewTransition.
    if (node.dataset.look != null || node.classList.contains("runway-shot")) tagPhoto(node, slug);
  }
  router.prefetch(href);
  router.push(href);
}

/** Shrink the gallery back into the photo it grew from. */
export function returnFromProduct(router: ProductRouter, slug: string) {
  const name = productPhotoName(slug);
  const source = rememberedSource(slug);
  const gallery = document.querySelector<HTMLElement>("[data-product-destination]");
  if (gallery) {
    gallery.style.viewTransitionName = name;
    gallery.style.viewTransitionClass = "morph";
  }
  runMorph(
    () => router.back(),
    () => {
      if (morphDestinationReady(name)) return true;
      const node = landingPhoto(slug, source);
      if (!node || node.getBoundingClientRect().width < 1) return false;
      tagPhoto(node, slug);
      node.scrollIntoView({ block: "center", inline: "center" });
      return true;
    },
  );
}

export function ProductPhoto({
  slug,
  className,
  children,
}: {
  slug: string;
  named?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  function followLink(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!event.currentTarget.closest("a")) return;
    event.preventDefault();
    openProduct(router, ref.current, slug);
  }

  const name = productPhotoName(slug);

  return (
    <ViewTransition name={name} share="morph" default="none">
      <div ref={ref} data-product-photo="" data-slug={slug} className={className} onClick={followLink}>
        {children}
      </div>
    </ViewTransition>
  );
}
