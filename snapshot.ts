import { writeFile } from "node:fs/promises";
import { fetchStars } from "./src/github.ts";

const library = await fetchStars(new AbortController().signal, console.log);
await writeFile("dist/library.json", JSON.stringify(library));
console.log("Public stars:", library.repos.length);
