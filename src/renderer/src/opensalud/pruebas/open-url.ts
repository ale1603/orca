/** Opens a GitLab page in the user's browser (empty URLs are ignored). */
export function openUrl(url: string): void {
  if (url) {
    void window.api.shell.openUrl(url)
  }
}
