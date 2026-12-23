import { z } from "zod";

export const itemId = z.number().int().min(1).describe("Item id from list_items");
export const layerId = z.number().int().min(1).describe("Layer id from get_composition");
export const layerIds = z.array(z.number().int().min(1)).min(1).max(200).describe("Layer ids from get_composition");
export const compId = itemId.optional().describe("Composition id from list_items. Default: the open composition.");
export const name = z.string().min(1).max(255);
/** A time in seconds. */
export const at = z.number().min(0).max(10_800);
/** Layers may start before the composition does. */
export const layerTime = z.number().min(-10_800).max(10_800);
export const label = z.number().int().min(0).max(16).describe("Position in After Effects' list of label colors; 0 is none");
export const overwrite = z.boolean().default(false).describe("Replace an existing file. Use only if the user asked for it.");
export const discardChanges = z.boolean().default(false).describe("Give up unsaved changes in the open project. Ask the user first.");

/** "#RRGGBB" from the client; After Effects wants numbers from 0 to 1. */
export const color = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Colors look like "#FF8800"')
  .transform((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));

export const point = z.array(z.number()).length(2);
export const vector = z.array(z.number()).min(2).max(3);
const points = z.array(point).min(2).max(2000);

export const shapePath = z
  .object({
    vertices: points,
    inTangents: points.optional().describe("Relative to each vertex"),
    outTangents: points.optional().describe("Relative to each vertex"),
    closed: z.boolean().default(true),
  })
  .refine((p) => [p.inTangents, p.outTangents].every((t) => !t || t.length === p.vertices.length), "Give one tangent for each vertex");

export const propertyPath = z
  .array(z.string().min(1))
  .min(1)
  .max(12)
  .describe('Steps from the layer to the property, from list_properties, such as ["ADBE Transform Group", "ADBE Position"]. A step is a name, a match name or "#2" for the second in its group.');

export const propertyValue = z
  .union([z.number(), z.boolean(), z.string().max(20_000), z.array(z.number()).min(1).max(4), shapePath])
  .describe("A number, true or false, a list of numbers (points; colors as red, green, blue, alpha from 0 to 1), a path, or a text for Source Text");
