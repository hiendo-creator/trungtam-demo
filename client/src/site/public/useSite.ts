import { RefObject, useEffect, useState } from "react";
import { fetchHome, fetchPublishedPosts } from "../siteApi";
import { mergeHome } from "../siteDefaults";
import { PostMeta, SiteHome } from "../siteTypes";

const HOME_KEY = "hv_site_home_v1";

function readStoredHome(): SiteHome | null {
  try {
    const raw = localStorage.getItem(HOME_KEY);
    return raw ? mergeHome(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * Homepage content. Returns the last copy this browser saw at once (so a
 * returning visitor gets an instant page), then the fresh one. First-time
 * visitors get null until Firestore answers (a few hundred ms).
 */
export function useSiteHome(): SiteHome | null {
  const [home, setHome] = useState<SiteHome | null>(() => readStoredHome());
  useEffect(() => {
    let alive = true;
    fetchHome().then((h) => {
      if (!alive) return;
      const json = JSON.stringify(h);
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(HOME_KEY);
        if (stored !== json) localStorage.setItem(HOME_KEY, json);
      } catch {
        /* private mode / quota: fine */
      }
      // Unchanged content: keep the object so the page does not render twice.
      if (stored === json) setHome((cur) => cur ?? h);
      else setHome(h);
    });
    return () => {
      alive = false;
    };
  }, []);
  return home;
}

export function usePublishedPosts(max = 60): { posts: PostMeta[]; loading: boolean; error: boolean } {
  const [state, setState] = useState<{ posts: PostMeta[]; loading: boolean; error: boolean }>({
    posts: [],
    loading: true,
    error: false,
  });
  useEffect(() => {
    let alive = true;
    const load = () => {
      fetchPublishedPosts(max)
        .then((posts) => alive && setState({ posts, loading: false, error: false }))
        .catch((err) => {
          console.warn("[site] posts", err);
          if (alive) setState({ posts: [], loading: false, error: true });
        });
    };
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === "hv_site_cache_rev" || e.key === "__HVEDU_LOCAL_DB_REV__") load();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      alive = false;
      window.removeEventListener("storage", onStorage);
    };
  }, [max]);
  return state;
}

/** Adds .is-in to every [data-reveal] inside root once it scrolls into view. */
export function useReveal(root: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)"));
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      items.forEach((i) => i.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -4% 0px", threshold: 0.05 },
    );
    items.forEach((i) => io.observe(i));
    // Safety fallback: never leave visible above-the-fold cards hidden.
    const t = window.setTimeout(() => {
      items.forEach((i) => {
        const r = i.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) i.classList.add("is-in");
      });
    }, 350);
    return () => {
      window.clearTimeout(t);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Sets <title> and the description meta for a public page. */
export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = title;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const prevDesc = meta?.content;
    if (meta && description) meta.content = description;
    return () => {
      document.title = prev;
      if (meta && prevDesc !== undefined) meta.content = prevDesc;
    };
  }, [title, description]);
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** Zalo field may hold a full link or just a phone number. */
export function zaloHref(zalo: string): string {
  const v = zalo.trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  return `https://zalo.me/${v.replace(/[^\d]/g, "")}`;
}
