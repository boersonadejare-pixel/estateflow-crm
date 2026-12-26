import { useEffect, useState } from "react";

// Plain "#page" or "#page-RECORDID" hashes: works on any static host, no server rewrites.
const read = () => {
  const raw = window.location.hash.replace(/^#/, "");
  const i = raw.indexOf("-");
  return i === -1 ? { page: raw || "overview", id: undefined } : { page: raw.slice(0, i), id: raw.slice(i + 1) };
};

export function useRoute() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const go = (page: string, id?: string) => {
  window.location.hash = id ? `${page}-${id}` : page;
};
