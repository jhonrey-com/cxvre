export const LEGAL_HEADER_OFFSET = 112;

export interface SectionPosition {
  id: string;
  top: number;
}

/**
 * Deterministic top-synced scroll-spy resolver for sticky documentation TOCs.
 * Evaluates each section's bounding `top` against `LEGAL_HEADER_OFFSET` (112px)
 * so the active TOC heading matches the top-most visible reading section.
 */
export function resolveActiveSectionId(
  items: SectionPosition[],
  scrollY: number,
  innerHeight: number,
  docHeight: number,
  headerOffset: number = LEGAL_HEADER_OFFSET
): string {
  if (items.length === 0) return "";
  if (scrollY <= 40) return items[0].id;
  if (docHeight > 0 && scrollY + innerHeight >= docHeight - 24) {
    return items[items.length - 1].id;
  }

  let activeId = items[0].id;
  for (const item of items) {
    if (item.top <= headerOffset) {
      activeId = item.id;
    } else {
      break;
    }
  }
  return activeId;
}

