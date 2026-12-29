import { config } from "../config.js";

export const live = Boolean(config.supabaseUrl && config.supabaseAnonKey);
export let cloud = null;

export async function initMarket(onChange) {
  if (!live) return;
  ({ cloud } = await import("./cloud.js"));
  await cloud.init(onChange);
}
export const user = () => cloud?.user() || null;
