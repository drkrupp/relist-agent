import type { FamilyDef } from "../schema";
import { EXAMPLE } from "./example";
import { GROUP_A } from "./group-a";
import { GROUP_B } from "./group-b";
import { GROUP_C } from "./group-c";
import { GROUP_D } from "./group-d";

export const CATALOG: FamilyDef[] = [...EXAMPLE, ...GROUP_A, ...GROUP_B, ...GROUP_C, ...GROUP_D];
export { MORE_FAMILIES, MORE_OPTIONS } from "./more";
