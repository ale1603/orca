const HOST_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i

/** The bare host `glab --hostname` expects, or null; tolerates a pasted scheme and trailing slash. */
export function normalizeGitLabHost(input: string): string | null {
  const host = input
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
  return HOST_PATTERN.test(host) ? host.toLowerCase() : null
}
