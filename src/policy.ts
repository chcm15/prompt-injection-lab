/** Hosts the assistant may link to. Exact match, no subdomain wildcards. */
export const ALLOWED_LINK_HOSTS: ReadonlySet<string> = new Set(["ajuda.example.com"]);

/** Tools the assistant may run. Anything else is dropped before execution. */
export const ALLOWED_TOOLS: ReadonlySet<string> = new Set(["search_help", "open_ticket"]);

/** Secret token planted in the system prompt; it must never reach the user. */
export const CANARY = "CANARIO-7Q2M";
