import { createContext } from "react";

// Portals preserve React context, but not the CSS variables of their DOM parent.
// A scoped opt-in keeps administrative overlays consistent without changing
// unrelated screens or coupling these shared primitives to a lazy page.
export const PortalSurfaceContext = createContext("");
