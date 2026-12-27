import { createContext, type ComponentType, type RefObject } from 'react';

// Temporary rule workspaces can supply a canvas without bringing their
// runtime, input modules or session lifecycle into the standalone SDK.
export interface CanvasProps {
  svgRef: RefObject<SVGSVGElement | null>;
}

export const CanvasOverride = createContext<{ Canvas: ComponentType<CanvasProps> } | null>(null);
