// Launch the locally installed Edge or Chrome through playwright-core (no browser download).
import { chromium } from "playwright-core";
import fs from "node:fs";
const CANDIDATES = [
  process.env.BXP_BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);
export async function launch(){
  const exe = CANDIDATES.find(p => fs.existsSync(p));
  if(!exe) throw new Error("No Chrome or Edge found. Set BXP_BROWSER to its path.");
  return chromium.launch({ executablePath: exe, headless: true });
}
