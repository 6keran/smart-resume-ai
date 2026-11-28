// Lightweight dependency-free cache invalidation registry to avoid circular imports across learning services.
const catalogInvalidators = new Set<() => void>();
const userPlanInvalidators = new Set<(userId?: string) => void>();

export function registerCatalogInvalidator(fn: () => void): void {
  catalogInvalidators.add(fn);
}

export function registerUserPlanInvalidator(fn: (userId?: string) => void): void {
  userPlanInvalidators.add(fn);
}

export function notifyCatalogChanged(): void {
  for (const fn of catalogInvalidators) {
    try {
      fn();
    } catch {}
  }
  notifyUserPlanChanged();
}

export function notifyUserPlanChanged(userId?: string): void {
  for (const fn of userPlanInvalidators) {
    try {
      fn(userId);
    } catch {}
  }
}
