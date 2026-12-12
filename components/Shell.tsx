"use client";

import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface ViewMeta {
  id: string;
  /** Section letter (A-E). Overview and Sources have none. */
  letter?: string;
  label: string;
  hint: string;
}

/** `#window=<i>` is the explorer's deep link, so it selects the explorer view. */
function viewFromHash(hash: string, ids: string[], deepLinkView: string): string {
  const h = hash.replace(/^#/, "");
  if (/^window=\d+/.test(h)) return deepLinkView;
  return ids.includes(h) ? h : ids[0];
}

/**
 * Side rail plus one visible view at a time. The children are the views, in the same order as `views`.
 * All views stay mounted (so their controls keep their state); the inactive ones are `hidden`.
 */
export default function Shell({
  views,
  deepLinkView,
  railNote,
  children,
}: {
  views: ViewMeta[];
  deepLinkView: string;
  railNote: ReactNode;
  children: ReactNode;
}) {
  const ids = views.map((v) => v.id);
  const [active, setActive] = useState(ids[0]);
  const [marker, setMarker] = useState<{ x: number; y: number } | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const shown = useRef(ids[0]);
  const kids = Children.toArray(children);

  useEffect(() => {
    const sync = () => setActive(viewFromHash(window.location.hash, ids, deepLinkView));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Slide the marker onto the active item; re-measure when the rail changes shape (desktop column / mobile row).
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const place = () => {
      const slot = track.querySelector<HTMLElement>('a[aria-current="page"] .slot');
      if (slot) setMarker({ x: slot.offsetLeft, y: slot.offsetTop });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(track);
    return () => ro.disconnect();
  }, [active]);

  useEffect(() => {
    // Only when the view really changed (not on mount, and not on a repeated effect run).
    if (shown.current === active) return;
    shown.current = active;
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
    const track = trackRef.current;
    const link = track?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (track && link && track.scrollWidth > track.clientWidth) {
      track.scrollTo({ left: link.offsetLeft - track.clientWidth / 3, behavior: "smooth" });
    }
  }, [active]);

  const at = ids.indexOf(active);
  const prev = at > 0 ? views[at - 1] : null;
  const next = at < views.length - 1 ? views[at + 1] : null;

  return (
    <div className="shell">
      <aside className="rail">
        <a className="brand" href={`#${ids[0]}`}>
          Pupil benchmark appendix
        </a>
        <p className="brand-sub">STAT GU4243, individual interpretation appendix</p>
        <nav aria-label="Sections">
          <div className="rail-track" ref={trackRef} data-ready={marker ? "" : undefined}>
            <span
              className="marker"
              aria-hidden="true"
              style={marker ? { transform: `translate(${marker.x}px, ${marker.y}px)` } : undefined}
            />
            <ul className="rail-list">
              {views.map((v) => (
                <li key={v.id}>
                  <a href={`#${v.id}`} aria-current={v.id === active ? "page" : undefined}>
                    <span className="slot" aria-hidden="true">
                      {v.letter ?? ""}
                    </span>
                    <span className="rail-text">
                      <span className="rail-label">{v.label}</span>
                      <span className="rail-hint">{v.hint}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
        <p className="rail-foot">{railNote}</p>
      </aside>

      <main ref={mainRef} tabIndex={-1}>
        {kids.map((child, i) => (
          <div key={ids[i]} className="view" hidden={ids[i] !== active}>
            {child}
          </div>
        ))}
        <nav className="pager" aria-label="Previous and next section">
          {prev ? (
            <a href={`#${prev.id}`} className="pager-link">
              <span className="pager-dir">Previous</span>
              <span className="pager-name">{prev.label}</span>
            </a>
          ) : (
            <span />
          )}
          {next ? (
            <a href={`#${next.id}`} className="pager-link pager-next">
              <span className="pager-dir">Next</span>
              <span className="pager-name">{next.label}</span>
            </a>
          ) : (
            <span />
          )}
        </nav>
      </main>
    </div>
  );
}
