import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./cloture-schema-next-headers.mjs", pathToFileURL("./scripts/"));
register("./node-ts-resolve.mjs", pathToFileURL("./scripts/"));
register("./cloture-schema-ts-load.mjs", pathToFileURL("./scripts/"));
