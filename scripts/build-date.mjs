// Pages のビルド時に、日本時間(JST)のビルド日を frontend/build-date.json へ書く（mise / stew-of-stars と同じ）。
import { writeFile } from "node:fs/promises";
const date = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
await writeFile(new URL("../frontend/build-date.json", import.meta.url), JSON.stringify({ date }) + "\n");
