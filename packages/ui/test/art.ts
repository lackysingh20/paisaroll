import { screen } from '@testing-library/react-native';

interface JsonNode {
  type: string;
  props: Record<string, unknown>;
  children: (JsonNode | string)[] | null;
}

/** Every host element on the screen. */
export function drawn(): JsonNode[] {
  const out: JsonNode[] = [];
  const walk = (node: JsonNode | string | null) => {
    if (node === null || typeof node === 'string') return;
    out.push(node);
    node.children?.forEach(walk);
  };
  const json = screen.toJSON() as JsonNode | JsonNode[] | null;
  (Array.isArray(json) ? json : [json]).forEach(walk);
  return out;
}

/** Everything written or read out in the tree: art has nothing of either. */
export function writing(): string[] {
  return drawn().flatMap((node) => [
    ...(node.children ?? []).filter((c) => typeof c === 'string'),
    ...['accessibilityLabel', 'accessibilityHint', 'content']
      .map((prop) => node.props[prop])
      .filter((v) => typeof v === 'string'),
    ...(/text|tspan/i.test(node.type) ? [`<${node.type}>`] : []),
  ]);
}
