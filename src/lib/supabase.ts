import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Read before the client starts: it consumes and clears the sign-in link's URL fragment.
const fragment = new URLSearchParams(window.location.hash.slice(1));
export const linkType = fragment.get("type"); // "invite" | "recovery" | null
export const linkError = fragment.get("error_description");

/** Null when no project is configured; the app then runs on demo data. */
export const supabase = url && key ? createClient(url, key) : null;
