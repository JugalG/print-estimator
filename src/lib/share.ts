import { notifications } from '@mantine/notifications'

export async function copyText(text: string, what = 'Text'): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Older browsers or no clipboard permission.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    if (!ok) {
      notifications.show({ color: 'red', message: 'Could not copy. Select the text and copy it by hand.' })
      return false
    }
  }
  notifications.show({ color: 'teal', message: `${what} copied` })
  return true
}

const isTouch = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** On phones, open the share sheet (WhatsApp is one tap away); on PCs, open WhatsApp Web. */
export async function shareToWhatsApp(text: string) {
  if (isTouch() && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
}

export function openEmail(subject: string, body: string, to = '') {
  const href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  window.location.href = href
}
