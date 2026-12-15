import { toast } from 'sonner'

export function appPath(project: string, inside: string, search = ''): string {
  const path = inside.replace(/^\/+|\/+$/g, '')
  return `/${project}${path ? `/${path}` : ''}${search}`
}

export function previewUrl(path: string, origin = window.location.origin): string {
  return new URL(path, origin).href
}

export async function copyPreviewLink(path: string): Promise<string> {
  const url = previewUrl(path)
  try {
    await navigator.clipboard.writeText(url)
    toast.success('Preview link copied', { description: url })
  } catch {
    toast('Copy this preview link', { description: url, duration: 10_000 })
  }
  return url
}

export function openPreview(path: string): void {
  window.open(previewUrl(path), '_blank', 'noopener')
}
