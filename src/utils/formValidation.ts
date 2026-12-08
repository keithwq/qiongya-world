// Post-interaction accessible form validation sync (follows modern-web-guidance validate-input-after-interaction)
// Keeps aria-invalid and dynamic aria-describedby synchronized with :user-invalid, plus a single polite live region.

let initialized = false;
let announcer: HTMLDivElement | null = null;
let announceTimer: number | undefined;
let announcedField: Element | null = null;

const flagged = new WeakSet<Element>();
const announced = new WeakSet<Element>();
const dirtyFallback = new WeakMap<Element, { hasInteracted: boolean; hasBlurred: boolean }>();

function linkError(el: HTMLElement, shown: boolean) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

function spokenText(node: HTMLElement): string {
  const copy = node.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
    n.replaceWith(`${n.getAttribute('aria-label')}: `);
  });
  return (copy.textContent || '').replace(/\s+/g, ' ').trim();
}

function announceError(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  if (!announcer || !el.dataset.error) return;
  const errorEl = document.getElementById(el.dataset.error);
  if (!errorEl) return;
  const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
  window.clearTimeout(announceTimer);
  announcer.textContent = '';
  announcedField = el;
  announceTimer = window.setTimeout(() => {
    if (announcer) announcer.textContent = label + spokenText(errorEl);
  }, 500);
}

function supportsUserInvalid(): boolean {
  try {
    return typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');
  } catch {
    return false;
  }
}

function syncNativeAria(el: Element | null, announce = false) {
  if (!el || !(el instanceof HTMLElement)) return;
  if (!el.matches('input, select, textarea')) return;
  const field = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  const invalid = field.matches(':user-invalid');

  if (invalid) {
    if (announce && !announced.has(field)) {
      announceError(field);
      announced.add(field);
    }
    field.setAttribute('aria-invalid', 'true');
    linkError(field, true);
    flagged.add(field);
  } else if (flagged.has(field) || field.getAttribute('aria-invalid') !== 'true') {
    field.setAttribute('aria-invalid', 'false');
    linkError(field, false);
    flagged.delete(field);
    announced.delete(field);
    if (announcedField === field && announcer) {
      window.clearTimeout(announceTimer);
      announcer.textContent = '';
    }
  }
}

function updateFallbackState(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, announce = false) {
  const isValid = field.validity.valid;
  field.classList.toggle('user-invalid-fallback', !isValid);
  field.classList.toggle('user-valid-fallback', isValid);
  field.setAttribute('aria-invalid', isValid ? 'false' : 'true');
  linkError(field, !isValid);
  if (!isValid && announce && !announced.has(field)) {
    announceError(field);
    announced.add(field);
  } else if (isValid) {
    announced.delete(field);
  }
}

export function initAccessibleFormValidation() {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.className = 'visually-hidden';
  document.body.append(announcer);

  const hasNative = supportsUserInvalid();

  if (hasNative) {
    document.addEventListener('blur', (e) => syncNativeAria(e.target as Element, true), true);
    document.addEventListener('input', (e) => {
      const target = e.target as Element | null;
      if (target instanceof HTMLElement && target.hasAttribute('aria-invalid')) {
        syncNativeAria(target);
      }
    });
    document.addEventListener('change', (e) => syncNativeAria(e.target as Element, true), true);
    document.addEventListener(
      'invalid',
      (e) => {
        const target = e.target as Element | null;
        if (target) {
          announced.add(target);
          syncNativeAria(target);
        }
      },
      true
    );
    document.addEventListener(
      'reset',
      (e) => {
        const form = e.target as HTMLFormElement | null;
        if (form?.elements) {
          window.setTimeout(() => {
            Array.from(form.elements).forEach((el) => syncNativeAria(el));
          });
        }
      },
      true
    );
  } else {
    document.addEventListener(
      'blur',
      (e) => {
        const el = e.target as HTMLInputElement | null;
        if (!el?.checkValidity) return;
        const st = dirtyFallback.get(el) ?? { hasInteracted: false, hasBlurred: false };
        st.hasBlurred = true;
        dirtyFallback.set(el, st);
        if (st.hasInteracted) updateFallbackState(el, true);
      },
      true
    );
    document.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement | null;
      if (!el?.checkValidity) return;
      const st = dirtyFallback.get(el) ?? { hasInteracted: false, hasBlurred: false };
      st.hasInteracted = true;
      dirtyFallback.set(el, st);
      if (st.hasBlurred) updateFallbackState(el, false);
    });
    document.addEventListener(
      'invalid',
      (e) => {
        const el = e.target as HTMLInputElement | null;
        if (!el?.checkValidity) return;
        dirtyFallback.set(el, { hasInteracted: true, hasBlurred: true });
        updateFallbackState(el, false);
      },
      true
    );
  }
}
