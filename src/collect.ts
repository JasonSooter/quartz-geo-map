import type { FullSlug, QuartzPluginData } from "@quartz-community/types";
import { transformLink } from "@quartz-community/utils";
import {
  noteCoords,
  tagToIcon,
  markerType,
  markerMedia,
  markerMedium,
  canonicalRoles,
  type GeoMarker,
  type GeoSource,
  type InlineGeo,
  type RawGeoSource,
} from "./markers";

/** URL slug of the aggregated map page. */
export const MAP_SLUG = "map" as FullSlug;

export type LinkResolution = "absolute" | "relative" | "shortest";

/** Sources listed per popup; the rest are summarised as "+N more". */
const MAX_SOURCES = 3;

/**
 * Aggregate two kinds of markers across every published note:
 *  1. note-level pins from a `coordinates` frontmatter property, and
 *  2. inline `[label](geo:lat,lng) #place/type` references (from the transformer).
 */
export function collectMarkers(
  allFiles: QuartzPluginData[],
  pageSlug: FullSlug,
  linkResolution: LinkResolution = "shortest",
): GeoMarker[] {
  const allSlugs = allFiles
    .map((f) => f.slug)
    .filter((s): s is FullSlug => typeof s === "string");
  const markers: GeoMarker[] = [];
  const link = (slug: FullSlug) =>
    transformLink(pageSlug, slug, { strategy: linkResolution, allSlugs });

  // Wikilink target (title, alias or file name, case-insensitive) → slug, so a
  // source's `[[Book]]` becomes a link to that book's note.
  const bySlugName = new Map<string, FullSlug>();
  for (const file of allFiles) {
    const slug = file.slug as FullSlug | undefined;
    if (!slug) continue;
    const fm = (file.frontmatter ?? {}) as Record<string, unknown>;
    const aliases = Array.isArray(fm.aliases) ? fm.aliases : [];
    const names = [
      fm.title,
      ...aliases,
      slug.split("/").pop()?.replace(/-/g, " "),
    ];
    for (const n of names) {
      if (typeof n === "string" && n) {
        const key = n.toLowerCase();
        if (!bySlugName.has(key)) bySlugName.set(key, slug);
      }
    }
  }
  const resolveSources = (raw: RawGeoSource[]): GeoSource[] =>
    raw.map(({ target, ...src }) => {
      const slug = target ? bySlugName.get(target.toLowerCase()) : undefined;
      return slug ? { ...src, url: link(slug) } : src;
    });

  for (const file of allFiles) {
    const slug = file.slug as FullSlug | undefined;
    if (!slug) continue;
    const fm = (file.frontmatter ?? {}) as Record<string, unknown>;
    const url = link(slug);
    const title =
      typeof fm.title === "string" && fm.title.length > 0
        ? fm.title
        : file.slug || "Untitled";
    const summary =
      typeof fm.description === "string" && fm.description
        ? fm.description
        : (file.geoSummary as string | undefined);

    // 1. note-level coordinates
    const coords = noteCoords(fm);
    if (coords) {
      const flag = typeof fm.flag === "string" ? fm.flag : undefined;
      const icon = typeof fm.icon === "string" ? fm.icon : undefined;
      const sources = resolveSources((file.geoSources ?? []) as RawGeoSource[]);
      markers.push({
        title,
        url,
        lat: coords[0],
        lng: coords[1],
        color: typeof fm.color === "string" ? fm.color : undefined,
        flag,
        icon,
        type: markerType({ icon, flag }),
        medium: markerMedium(icon),
        media: markerMedia(icon, {
          readingIcon:
            typeof fm.reading_icon === "string" ? fm.reading_icon : undefined,
          hasSources: sources.length > 0,
        }),
        summary,
        ...capSources(sources),
      });
    }

    // 2. inline geo links
    const links = (file.geoLinks ?? []) as InlineGeo[];
    for (const g of links) {
      const icon = tagToIcon(g.tag);
      markers.push({
        title: g.label || title,
        url,
        lat: g.lat,
        lng: g.lng,
        icon,
        type: markerType({ icon }),
        medium: markerMedium(icon),
        // An inline mention's source is the note it appears in.
        sources: [{ title, url, line: summary }],
        from: [title],
      });
    }
  }
  return markers;
}

function capSources(
  sources: GeoSource[],
): Pick<GeoMarker, "sources" | "moreSources" | "roles" | "from" | "by"> {
  if (!sources.length) return {};
  const extra = sources.length - MAX_SOURCES;
  const filters = {
    roles: canonicalRoles(sources.map((s) => s.role)),
    from: [...new Set(sources.map((s) => s.title))],
    by: [
      ...new Set(sources.map((s) => s.author).filter((a): a is string => !!a)),
    ],
  };
  return extra > 0
    ? { sources: sources.slice(0, MAX_SOURCES), moreSources: extra, ...filters }
    : { sources, ...filters };
}
