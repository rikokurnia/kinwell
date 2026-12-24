// Only offer sharing for a direct invitation on the configured Kinavi origin.
export function familyInviteUrl(raw: string | undefined, appUrl: string): string {
  if (!raw) return ''
  try {
    const url = new URL(raw)
    const origin = new URL(appUrl).origin
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) return ''
    if (!/^\/family\/invite\/[A-Za-z0-9_-]{16,256}$/.test(url.pathname)) return ''
    return raw === origin + url.pathname ? raw : ''
  } catch {
    return ''
  }
}
