import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  FilePath,
  QuartzEmitterPlugin,
  QuartzPluginData,
} from "@quartz-community/types";
import { collectMarkers, MAP_SLUG, type LinkResolution } from "./collect";
import { DATA_FILE, DETAILS_FILE, splitMarkers } from "./markers";

/**
 * Emitter: writes the `/map` page's markers to two JSON files instead of the
 * page's HTML, which ran to megabytes on a site with thousands of places.
 *  - DATA_FILE: what the map and its filters need. Loaded with the map.
 *  - DETAILS_FILE: popup summaries and sources. Loaded once the map is up.
 * Both carry the same `version`, so the client can tell when a deploy between
 * the two requests left it with files that don't belong together.
 */
export const GeoMapData: QuartzEmitterPlugin = () => ({
  name: "GeoMapData",
  async emit(ctx, content) {
    const allFiles = content.map(
      ([, file]) => (file as { data: QuartzPluginData }).data,
    );
    const cfg = ctx.cfg.configuration as {
      geoMapLinkResolution?: LinkResolution;
    };
    const { points, details } = splitMarkers(
      collectMarkers(allFiles, MAP_SLUG, cfg.geoMapLinkResolution),
    );
    const version = createHash("sha256")
      .update(JSON.stringify([points, details]))
      .digest("hex")
      .slice(0, 12);

    const written: FilePath[] = [];
    for (const [name, body] of [
      [DATA_FILE, { version, markers: points }],
      [DETAILS_FILE, { version, details }],
    ] as const) {
      const file = path.join(ctx.argv.output, name);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(body));
      written.push(file as FilePath);
    }
    return written;
  },
});
