import { z } from "zod";
import { at, compId, label, layerId, layerTime, name, propertyPath, propertyValue } from "../../schemas/common.js";
import { DESTRUCTIVE, json, READ, WRITE, type ToolContext } from "./registry.js";

const markerTarget = { compId, layerId: layerId.optional().describe("For markers on a layer instead of the composition") };

export function propertyTools({ tool, bridge }: ToolContext): void {
  tool(
    "list_properties",
    "List a layer's properties with their paths and values: transform, effects, masks, shapes, text and more. Start with onlyModified or a low depth, then look into a group with path.",
    READ,
    {
      layerId,
      path: z.array(z.string().min(1)).max(12).default([]).describe('Group to look into, such as ["ADBE Effect Parade"]. Default: the layer.'),
      depth: z.number().int().min(1).max(8).default(1).describe("How many levels to go down"),
      onlyModified: z.boolean().default(false).describe("Only what was changed from its default"),
    },
    async (input) => json(await bridge.call("list_properties", input)),
  );

  tool(
    "get_property",
    "Get one property with its keyframes and expression.",
    READ,
    { layerId, path: propertyPath, time: at.optional().describe("Also return the value at this time, with keyframes and expression applied") },
    async (input) => json(await bridge.call("get_property", input)),
  );

  tool(
    "set_properties",
    "Set properties that are not animated, on one or more layers.",
    WRITE,
    { changes: z.array(z.object({ layerId, path: propertyPath, value: propertyValue })).min(1).max(100) },
    async (input) => json(await bridge.call("set_properties", input)),
  );

  tool(
    "set_keyframes",
    "Animate a property. A keyframe at a time that already has one changes it.",
    WRITE,
    {
      layerId,
      path: propertyPath,
      keyframes: z
        .array(
          z.object({
            time: layerTime.describe("Seconds, in the composition"),
            value: propertyValue,
            interpolation: z.enum(["linear", "ease", "hold"]).default("ease").describe("ease starts and stops gently; hold jumps"),
            influence: z.number().min(0.1).max(100).default(33.33).describe("For ease: higher is a stronger ease"),
          }),
        )
        .min(1)
        .max(500),
      replace: z.boolean().default(false).describe("Remove the property's other keyframes first"),
      straightPath: z.boolean().default(true).describe("For positions: move in straight lines instead of After Effects' automatic curves"),
    },
    async (input) => json(await bridge.call("set_keyframes", input)),
  );

  tool(
    "delete_keyframes",
    "Remove keyframes. When the last one goes, the property keeps its value.",
    DESTRUCTIVE,
    { layerId, path: propertyPath, times: z.array(layerTime).min(1).optional().describe("Seconds. Omit to remove all.") },
    async (input) => json(await bridge.call("delete_keyframes", input)),
  );

  tool(
    "set_expression",
    'Drive a property with an After Effects expression, such as "wiggle(2, 30)" or "loopOut()". One that After Effects reports an error for is not kept.',
    WRITE,
    { layerId, path: propertyPath, expression: z.string().max(20_000).describe("Empty removes the expression") },
    async (input) => json(await bridge.call("set_expression", input)),
  );

  tool(
    "update_property",
    "Rename an effect, mask or shape, or turn it on or off.",
    WRITE,
    { layerId, path: propertyPath, name: name.optional(), enabled: z.boolean().optional() },
    async (input) => {
      if (input.name === undefined && input.enabled === undefined) throw new Error("Give a name or enabled");
      return json(await bridge.call("update_property", input));
    },
  );

  tool(
    "remove_property",
    "Remove an effect, mask, shape or text animator from a layer.",
    DESTRUCTIVE,
    { layerId, path: propertyPath },
    async (input) => json(await bridge.call("remove_property", input)),
  );

  tool(
    "list_effects",
    "Find installed effects and their match names.",
    READ,
    { query: z.string().default("").describe("Part of the name or category"), limit: z.number().int().min(1).max(500).default(50) },
    async (input) => json(await bridge.call("list_effects", input)),
  );

  tool(
    "apply_effect",
    "Add an effect to a layer. Returns its properties with paths; change them with set_properties, set_keyframes or set_expression.",
    WRITE,
    { layerId, effect: z.string().min(1).describe('Match name from list_effects, such as "ADBE Gaussian Blur 2"'), name: name.optional() },
    async (input) => json(await bridge.call("apply_effect", input)),
  );

  tool("list_markers", "List the markers of a composition or layer.", READ, markerTarget, async (input) => json(await bridge.call("list_markers", input)));

  tool(
    "add_markers",
    "Add markers to a composition or layer. A marker at a time that already has one replaces it.",
    WRITE,
    {
      ...markerTarget,
      markers: z
        .array(
          z.object({
            time: at,
            comment: z.string().max(5000).default(""),
            duration: z.number().min(0).max(10_800).optional().describe("Seconds"),
            chapter: z.string().max(128).optional(),
            label: label.optional(),
          }),
        )
        .min(1)
        .max(500),
    },
    async (input) => json(await bridge.call("add_markers", input)),
  );

  tool(
    "delete_markers",
    "Delete the markers at these times.",
    DESTRUCTIVE,
    { ...markerTarget, times: z.array(at).min(1).max(500).describe("Seconds, from list_markers") },
    async (input) => json(await bridge.call("delete_markers", input)),
  );
}
