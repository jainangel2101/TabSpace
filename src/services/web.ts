/** The few things that go online, each only after someone sets it up. */
import { isSupportedUrl } from "./browser";

const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, minutes: number, read: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < minutes * 60_000) return hit.value as T;
  const value = await read();
  cache.set(key, { at: Date.now(), value });
  return value;
}

const get = async (url: string) => {
  const reply = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12_000) });
  if (!reply.ok) throw new Error(`The site answered with ${reply.status}.`);
  return reply;
};

export function weatherWord(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Cloudy";
  if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  if (code <= 86) return "Snow showers";
  return "Thunderstorm";
}

export const getWeather = (town: string) => cached(`weather:${town.toLowerCase()}`, 30, async () => {
  const found = (await (await get(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(town)}`)).json()) as { results?: Array<{ name: string; latitude: number; longitude: number }> };
  const place = found.results?.[0];
  if (!place) throw new Error(`No town called ${town} was found.`);
  const now = (await (await get(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`)).json()) as { current: { temperature_2m: number; weather_code: number } };
  return { place: place.name, degrees: Math.round(now.current.temperature_2m), word: weatherWord(now.current.weather_code) };
});

export const originOf = (url: string) => `${new URL(url).origin}/*`;
export interface FeedItem { title: string; url: string }

export const getFeed = (url: string) => cached(`feed:${url}`, 20, async (): Promise<FeedItem[]> => {
  const page = new DOMParser().parseFromString(await (await get(url)).text(), "text/xml");
  const items = [...page.querySelectorAll("item, entry")].slice(0, 8).map((item) => {
    const link = item.querySelector("link[rel='alternate']") ?? item.querySelector("link");
    return { title: item.querySelector("title")?.textContent?.trim() || "Untitled", url: (link?.getAttribute("href") || link?.textContent || "").trim() };
  }).filter((item) => isSupportedUrl(item.url));
  if (!items.length) throw new Error("No articles were found at that address.");
  return items;
});
