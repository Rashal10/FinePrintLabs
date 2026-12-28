// The same data the site uses, read from disk.
import { readFileSync } from "node:fs";
import { use, setCountry } from "../web/src/names.js";
import { useLeaflets } from "../web/src/safety.js";
const json = (f) => JSON.parse(readFileSync(new URL("../web/src/data/" + f, import.meta.url), "utf8"));
export const names = use(json("names.json"));
export const book = useLeaflets(json("leaflets.json"));
export { setCountry };
export const SLOTS = { morning: "08:00", noon: "14:00", evening: "18:00", night: "21:00" };
