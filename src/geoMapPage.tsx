import type {
  QuartzPageTypePlugin,
  QuartzComponent,
  QuartzComponentConstructor,
  QuartzComponentProps,
  VirtualPage,
  FullSlug,
} from "@quartz-community/types";
import { pathToRoot } from "@quartz-community/utils";
import { MAP_CSS, MAP_SCRIPT } from "./assets";
import { collectMarkers, MAP_SLUG, type LinkResolution } from "./collect";
import { DATA_FILE, DETAILS_FILE } from "./markers";

interface GeoMapPageOptions {
  /** Link resolution strategy; should match crawl-links. Default "shortest". */
  linkResolution?: LinkResolution;
  /** Page title. Default "Map". */
  title?: string;
  /** Meta/link-preview description for the page. */
  description?: string;
  /**
   * Link-preview image: an absolute URL, or a path under the site's `static/`
   * folder (e.g. "map-og.jpg"). Without one, og-image falls back to its default.
   */
  socialImage?: string;
}

const GeoMapBody: QuartzComponentConstructor = () => {
  const Body: QuartzComponent = ({
    fileData,
    allFiles,
    cfg,
  }: QuartzComponentProps) => {
    const pageSlug = (fileData.slug ?? MAP_SLUG) as FullSlug;
    const linkResolution = (cfg as { geoMapLinkResolution?: LinkResolution })
      .geoMapLinkResolution;
    const empty =
      collectMarkers(allFiles, pageSlug, linkResolution).length === 0;
    const root = pathToRoot(pageSlug);

    return (
      <div class="geo-map-wrapper">
        {empty ? (
          <div class="geo-map-empty">
            No geolocated notes yet — add a <code>coordinates</code> property or
            an inline <code>[name](geo:lat,lng)</code> link.
          </div>
        ) : (
          <>
            {/* Holds the filter bar's place, so the map doesn't jump when the
                script fills it in. */}
            <div class="geo-filter geo-filter-pending" />
            <div
              class="geo-map"
              data-geo-src={`${root}/${DATA_FILE}`}
              data-geo-details={`${root}/${DETAILS_FILE}`}
            />
          </>
        )}
      </div>
    );
  };

  Body.css = MAP_CSS;
  Body.afterDOMLoaded = MAP_SCRIPT;
  return Body;
};

/**
 * Page type that generates a single virtual `/map` page aggregating every
 * geolocated note in the vault — both note-level pins and inline geo mentions.
 */
export const GeoMapPage: QuartzPageTypePlugin<GeoMapPageOptions> = (opts) => ({
  name: "GeoMapPage",
  priority: 20,
  match: ({ fileData }) => "isGeoMapPage" in fileData,
  generate(): VirtualPage[] {
    const title = opts?.title ?? "Map";
    const { description, socialImage } = opts ?? {};
    return [
      {
        slug: MAP_SLUG,
        title,
        data: {
          frontmatter: {
            title,
            tags: [],
            ...(description ? { description } : {}),
            ...(socialImage ? { socialImage } : {}),
          },
          ...(description ? { description } : {}),
          isGeoMapPage: true,
        },
      },
    ];
  },
  layout: "content",
  body: GeoMapBody,
});
