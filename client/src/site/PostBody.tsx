import { useMemo, useState } from "react";
import { sanitizePostHtml, youtubeThumb } from "./siteUtils";
import "./PostBody.css";

// Renders an article body (public post page and the editor's preview).
// The HTML is sanitized here, at render time, whoever wrote it.
// sanitizePostHtml turns each top-level YouTube embed into
// <figure class="hv-yt" data-yt="ID"></figure>; we split on those and render
// a React click-to-play preview, so YouTube loads nothing until asked.

const YT_SPLIT = /<figure class="hv-yt" data-yt="([A-Za-z0-9_-]{11})">\s*<\/figure>/;

export function YoutubeLite({ id, title = "Video YouTube" }: { id: string; title?: string }) {
  const [play, setPlay] = useState(false);
  return (
    <figure className="hv-yt">
      {play ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={title}
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <button type="button" className="hv-yt-btn" onClick={() => setPlay(true)} aria-label={`Phát ${title}`}>
          <img src={youtubeThumb(id)} alt="" loading="lazy" />
          <span className="hv-yt-play" aria-hidden="true" />
        </button>
      )}
    </figure>
  );
}

export default function PostBody({ html, className = "" }: { html: string; className?: string }) {
  const parts = useMemo(() => sanitizePostHtml(html).split(new RegExp(YT_SPLIT.source, "g")), [html]);
  return (
    <div className={`hv-prose ${className}`}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <YoutubeLite key={i} id={part} />
        ) : part.trim() ? (
          <div key={i} className="hv-prose-chunk" dangerouslySetInnerHTML={{ __html: part }} />
        ) : null,
      )}
    </div>
  );
}
