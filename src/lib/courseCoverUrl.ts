export function normalizeCourseCoverUrl(
  rawUrl: string | null | undefined,
  buildUrl: (endpoint: string) => string
): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let url = rawUrl.trim();
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;

  if (!url.startsWith('/') && !/^[a-z][a-z\d+.-]*:/i.test(url)) {
    url = `/${url}`;
  }
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (parsed.pathname.startsWith('/storage/') || parsed.pathname.startsWith('/api/v1/storage/')) {
        url = `${parsed.pathname}${parsed.search}`;
      }
    } catch {
      return url;
    }
  }

  if (url.includes('amazonaws.com') && url.includes('/thumbnails/')) {
    const idx = url.indexOf('/thumbnails/');
    const pathAfter = url.slice(idx + 1).split('?')[0];
    return buildUrl(`/api/v1/storage/s3/${pathAfter}`);
  }

  if (url.startsWith('/api/v1/') || url.startsWith('/storage/')) {
    return buildUrl(url);
  }
  return url;
}
