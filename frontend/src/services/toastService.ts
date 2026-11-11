export type ToastKind = 'success' | 'error' | 'info'

export type Toast = {
  id: number
  kind: ToastKind
  message: string
}

const DISMISS_AFTER_MS = 4500
const MAX_VISIBLE = 4

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()

function publish(next: Toast[]) {
  toasts = next
  listeners.forEach((listener) => listener())
}

export function dismissToast(id: number) {
  publish(toasts.filter((toast) => toast.id !== id))
}

export function showToast(message: string, kind: ToastKind = 'info') {
  const id = nextId
  nextId += 1
  publish([...toasts, { id, kind, message }].slice(-MAX_VISIBLE))
  setTimeout(() => dismissToast(id), DISMISS_AFTER_MS)
  return id
}

export function clearToasts() {
  publish([])
}

export function getToasts() {
  return toasts
}

export function subscribeToToasts(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
