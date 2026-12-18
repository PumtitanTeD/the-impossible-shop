// Only the manual static build uses the local, read-only catalog.
export const staticShowcase = import.meta.env.MODE === 'static';
