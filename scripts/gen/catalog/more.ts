import type { FamilyDef, SpecAxis } from "../schema";
import { MORE_ACTIVE, MORE_ACTIVE_OPTIONS } from "./more-active";
import { MORE_ELECTRONICS, MORE_ELECTRONICS_OPTIONS } from "./more-electronics";
import { MORE_HOME_LIFE, MORE_HOME_LIFE_OPTIONS } from "./more-home-life";
import { MORE_KITCHEN, MORE_KITCHEN_OPTIONS } from "./more-kitchen";
import { MORE_MEDIA, MORE_MEDIA_OPTIONS } from "./more-media";

// Products and spec options added after the original 114 families. The base
// marketplace (the first 900 listings) never draws from these, so adding or
// editing them changes only the grown listings and leaves the polished base
// descriptions valid.

/** New families, used only when growing the market. */
export const MORE_FAMILIES: FamilyDef[] = [...MORE_ELECTRONICS, ...MORE_MEDIA, ...MORE_HOME_LIFE, ...MORE_KITCHEN, ...MORE_ACTIVE];

/**
 * Extra spec options for existing families, used only when growing. Keyed by
 * family key; an axis with an existing name has its options appended, an axis
 * with a new name is added (its first option is the base, mult 1).
 */
export const MORE_OPTIONS: Record<string, SpecAxis[]> = {
  ...MORE_ELECTRONICS_OPTIONS,
  ...MORE_MEDIA_OPTIONS,
  ...MORE_HOME_LIFE_OPTIONS,
  ...MORE_KITCHEN_OPTIONS,
  ...MORE_ACTIVE_OPTIONS,
};
