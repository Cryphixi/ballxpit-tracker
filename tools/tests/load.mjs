// Loads the real game data, coach and rules into a Node VM the same way the page does (same files, same order).
import vm from "node:vm";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const FILES = ["data/game-data.js", "data/ballbylon.js", "draft/coach.js", "draft/js/rules.js", "draft/js/planner.js"];

export function loadRules(){
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.globalThis = ctx;
  for(const f of FILES) vm.runInContext(fs.readFileSync(ROOT + f, "utf8"), ctx, { filename: f });
  return { D: ctx.GAME_DATA, C: ctx.COACH, R: ctx.RULES, P: ctx.PLANNER, ctx };
}
