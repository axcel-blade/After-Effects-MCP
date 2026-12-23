import { z } from "zod";
import { at, color, compId, itemId, label, layerId, layerIds, layerTime, name, point, shapePath, vector } from "../../schemas/common.js";
import { DESTRUCTIVE, json, READ, WRITE, type ToolContext } from "./registry.js";

export const BLENDING_MODES = [
  "normal", "dissolve", "darken", "multiply", "color_burn", "linear_burn", "darker_color", "add", "lighten", "screen", "color_dodge",
  "linear_dodge", "lighter_color", "overlay", "soft_light", "hard_light", "linear_light", "vivid_light", "pin_light", "hard_mix",
  "difference", "exclusion", "subtract", "divide", "hue", "saturation", "color", "luminosity", "stencil_alpha", "stencil_luma",
  // The misspelling is After Effects' own name for it.
  "silhouete_alpha", "silhouette_luma", "alpha_add", "luminescent_premul",
] as const;

const placement = {
  start: layerTime.optional().describe("Where the layer's own time 0 is, in seconds. Moves the whole layer."),
  in: layerTime.optional().describe("First visible time in the composition, in seconds"),
  out: layerTime.optional().describe("End of the visible part, in seconds"),
  parentId: layerId.nullable().optional().describe("Layer whose transform this one follows; null removes it"),
  threeD: z.boolean().optional(),
  motionBlur: z.boolean().optional().describe("Also turn it on with update_composition"),
  blendingMode: z.enum(BLENDING_MODES).optional(),
  anchorPoint: vector.optional().describe("In the layer's own pixels"),
  position: vector.optional().describe("Pixels: x, y and z for 3D layers"),
  scale: vector.optional().describe("Percent: [100, 100] is full size"),
  rotation: z.number().optional().describe("Degrees"),
  opacity: z.number().min(0).max(100).optional(),
};

export function layerTools({ tool, bridge }: ToolContext): void {
  tool(
    "add_layer",
    "Add a layer on top of a composition: a project item, text, shape, solid, adjustment, null, camera or light. Shape layers start empty; fill them with add_shape.",
    WRITE,
    {
      compId,
      type: z.enum(["item", "text", "shape", "solid", "adjustment", "null", "camera", "light"]),
      itemId: itemId.optional().describe('For type "item": footage or a composition from list_items'),
      text: z.string().max(20_000).optional().describe('For type "text". Style it with set_text.'),
      color: color.optional().describe('For type "solid", such as "#FF8800"'),
      width: z.number().int().min(1).max(30_000).optional().describe("For solids. Default: the composition's size."),
      height: z.number().int().min(1).max(30_000).optional(),
      name: name.optional(),
      ...placement,
    },
    async (input) => json(await bridge.call("add_layer", input)),
  );

  tool(
    "update_layers",
    "Change layers: name, timing, order, parent, switches, blending, track matte, and transform values that are not animated. Only the given fields change.",
    WRITE,
    {
      layers: z
        .array(
          z.object({
            id: layerId,
            name: name.optional(),
            index: z.number().int().min(1).optional().describe("Position in the stack; 1 is the top"),
            stretch: z.number().min(-9900).max(9900).optional().describe("Percent of the normal length: 50 plays twice as fast, -100 backwards"),
            enabled: z.boolean().optional().describe("Visible"),
            audioEnabled: z.boolean().optional(),
            solo: z.boolean().optional(),
            shy: z.boolean().optional(),
            locked: z.boolean().optional(),
            guide: z.boolean().optional().describe("Not rendered"),
            adjustment: z.boolean().optional().describe("Its effects apply to the layers below"),
            collapse: z.boolean().optional().describe("Collapse transformations, or continuously rasterize vector layers"),
            label: label.optional(),
            trackMatte: z
              .object({ layerId, type: z.enum(["alpha", "alpha_inverted", "luma", "luma_inverted"]).default("alpha") })
              .nullable()
              .optional()
              .describe("Show this layer only where another layer is; null removes it"),
            ...placement,
          }),
        )
        .min(1)
        .max(100),
    },
    async (input) => json(await bridge.call("update_layers", input)),
  );

  tool(
    "duplicate_layers",
    "Copy layers with everything in them. The copies go above the originals, or on top of another composition.",
    WRITE,
    { ids: layerIds, compId: itemId.optional().describe("Composition to copy to. Default: the same one.") },
    async (input) => json(await bridge.call("duplicate_layers", input)),
  );

  tool("delete_layers", "Delete layers. Their source items stay in the project.", DESTRUCTIVE, { ids: layerIds }, async (input) =>
    json(await bridge.call("delete_layers", input)),
  );

  tool("split_layer", "Cut a layer in two at a time.", WRITE, { id: layerId, time: at.describe("Seconds, in the composition") }, async (input) =>
    json(await bridge.call("split_layer", input)),
  );

  tool(
    "precompose_layers",
    "Move layers into a new composition that takes their place as one layer.",
    WRITE,
    {
      ids: layerIds,
      name,
      moveAttributes: z.boolean().default(true).describe("Move effects, masks and keyframes too. Only a single layer can leave them behind."),
    },
    async (input) => json(await bridge.call("precompose_layers", input)),
  );

  tool(
    "set_text",
    "Change a text layer's text and style. Only the given fields change; the style applies to the whole text. Returns the size of the text in the layer's own pixels.",
    WRITE,
    {
      layerId,
      text: z.string().max(20_000).optional(),
      font: z.string().optional().describe('PostScript name from list_fonts, such as "Arial-BoldMT"'),
      size: z.number().min(0.1).max(1296).optional(),
      color: color.optional(),
      strokeColor: color.optional(),
      strokeWidth: z.number().min(0).max(1000).optional().describe("0 removes the stroke"),
      tracking: z.number().min(-1000).max(10_000).optional().describe("Letter spacing in 1/1000 em"),
      leading: z.number().min(0.1).max(5000).optional().describe("Line spacing in pixels"),
      align: z.enum(["left", "center", "right"]).optional(),
      centerAnchor: z.boolean().default(false).describe("Put the anchor point in the middle of the text, so position, scale and rotation use its center"),
    },
    async (input) => json(await bridge.call("set_text", input)),
  );

  tool(
    "list_fonts",
    "Find installed fonts and their PostScript names.",
    READ,
    { query: z.string().default("").describe("Part of the family, style or PostScript name"), limit: z.number().int().min(1).max(500).default(50) },
    async (input) => json(await bridge.call("list_fonts", input)),
  );

  tool(
    "add_shape",
    "Add a shape with its fill and stroke to a shape layer. It goes behind the layer's earlier shapes, so add the front one first. Positions are from the layer's center. Returns the paths of its properties for animating.",
    WRITE,
    {
      layerId,
      kind: z.enum(["rectangle", "ellipse", "star", "polygon", "path"]),
      name: name.optional(),
      size: point.optional().describe("Width and height, for rectangle and ellipse"),
      roundness: z.number().min(0).optional().describe("Corner radius of a rectangle"),
      points: z.number().int().min(3).max(1000).optional().describe("For star and polygon. Default 5."),
      radius: z.number().positive().optional().describe("Outer radius, for star and polygon"),
      innerRadius: z.number().positive().optional().describe("For star. Default: half the radius."),
      path: shapePath.optional().describe("For kind path"),
      position: point.optional(),
      rotation: z.number().optional().describe("Degrees"),
      fill: color.optional(),
      stroke: color.optional(),
      strokeWidth: z.number().min(0).max(5000).default(4),
      trimPaths: z.boolean().default(false).describe("Add Trim Paths, whose Start and End can be animated to draw the line"),
    },
    async (input) => {
      requireFields(input.kind, input);
      if (!input.fill && !input.stroke) throw new Error("Give a fill or a stroke, or the shape is invisible");
      return json(await bridge.call("add_shape", input));
    },
  );

  tool(
    "add_mask",
    "Add a mask to a layer. Coordinates are in the layer's own pixels, from its top left corner.",
    WRITE,
    {
      layerId,
      kind: z.enum(["rectangle", "ellipse", "path"]),
      center: point.optional().describe("For rectangle and ellipse"),
      size: point.optional().describe("For rectangle and ellipse"),
      path: shapePath.optional().describe("For kind path"),
      name: name.optional(),
      mode: z.enum(["none", "add", "subtract", "intersect", "lighten", "darken", "difference"]).default("add"),
      inverted: z.boolean().default(false),
      feather: z.number().min(0).max(32_000).optional(),
      opacity: z.number().min(0).max(100).optional(),
      expansion: z.number().min(-32_000).max(32_000).optional(),
    },
    async (input) => {
      requireFields(input.kind, input);
      if (input.kind !== "path" && !input.center) throw new Error(`A ${input.kind} mask needs a center`);
      return json(await bridge.call("add_mask", input));
    },
  );
}

function requireFields(kind: string, input: { size?: unknown; radius?: unknown; path?: unknown }): void {
  const field = kind === "path" ? "path" : kind === "star" || kind === "polygon" ? "radius" : "size";
  if (input[field] === undefined) throw new Error(`Kind ${kind} needs a ${field}`);
}
