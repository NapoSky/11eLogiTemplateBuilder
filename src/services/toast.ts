// Shared toast notification helper.
// Provides a consistent visual style across the app,
// and an optional inline action button (e.g. "Undo").

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  id?: string;
  type?: ToastType;
  position?: 'bottom-right' | 'top-center';
  duration?: number;
  actionLabel?: string;
  onAction?: () => void | boolean;
}

const COLORS: Record<ToastType, string> = {
  success: 'bg-emerald-600',
  error: 'bg-red-600',
  info: 'bg-gray-800 border border-gray-600',
  warning: 'bg-orange-950 border border-orange-500',
};

export function showToast(message: string, options: ToastOptions = {}): () => void {
  const { type = 'info', position = 'bottom-right', duration = 4000, actionLabel, onAction, id } = options;
  const placement = position === 'top-center'
    ? 'pointer-events-none top-4 left-1/2 -translate-x-1/2 w-max max-w-[min(42rem,calc(100vw-2rem))] leading-snug'
    : 'bottom-6 right-6';

  const toast = document.createElement('div');
  if (id) { document.getElementById(id)?.remove(); toast.id = id; }
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.className = `fixed ${placement} ${COLORS[type]} text-white px-4 py-3 rounded-lg shadow-2xl z-[100] flex items-center gap-3 text-sm animate-fade-in`;
  const dismiss = (): void => {
    clearTimeout(timer);
    toast.remove();
  };
  const timer = setTimeout(dismiss, duration);

  const text = document.createElement('span');
  text.textContent = message;
  toast.appendChild(text);

  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.textContent = actionLabel;
    btn.className = 'pointer-events-auto font-semibold underline underline-offset-2 hover:text-gray-200 transition-colors shrink-0';
    btn.addEventListener('click', () => {
      if (onAction() !== false) dismiss();
    });
    toast.appendChild(btn);
  }

  document.body.appendChild(toast);
  return dismiss;
}
