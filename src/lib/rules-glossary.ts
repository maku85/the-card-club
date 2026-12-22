import type { GlossaryEntry } from '@/types';

interface MarkdownNode {
  type: string;
  value?: string;
  url?: string;
  children?: MarkdownNode[];
}

const excluded = new Set(['heading', 'link', 'linkReference']);
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function remarkGlossary(glossary: GlossaryEntry[]) {
  const terms = new Map<string, number>();
  for (const [index, { term }] of glossary.entries()) {
    const alias = term.match(/\s*\((?:o\s+)?([^()]+)\)$/);
    const labels = alias ? [term.slice(0, alias.index), alias[1]] : [term];
    for (const label of labels) terms.set(label.toLowerCase(), index);
  }
  const alternatives = [...terms.keys()].sort((a, b) => b.length - a.length).map(escapeRegex);
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{M}\\p{N}])`,
    'giu',
  );

  return (tree: MarkdownNode) => {
    if (!alternatives.length) return;
    const linked = new Set<number>();

    function annotate(node: MarkdownNode): MarkdownNode[] {
      if (excluded.has(node.type)) return [node];
      if (node.type !== 'text' || !node.value) {
        if (node.children) node.children = node.children.flatMap(annotate);
        return [node];
      }

      const { value } = node;
      const parts: MarkdownNode[] = [];
      let start = 0;
      for (const { 0: term, index } of value.matchAll(pattern)) {
        const id = terms.get(term.toLowerCase());
        if (id === undefined || linked.has(id)) continue;
        if (index > start) parts.push({ type: 'text', value: value.slice(start, index) });
        parts.push({
          type: 'link',
          url: `#glossario-termine-${id}`,
          children: [{ type: 'text', value: term }],
        });
        linked.add(id);
        start = index + term.length;
      }
      if (parts.length === 0) return [node];
      if (start < value.length) parts.push({ type: 'text', value: value.slice(start) });
      return parts;
    }

    annotate(tree);
  };
}

// Keep remark-html's default sanitizer. Only these marked, already sanitized links become buttons.
export function renderGlossaryButtons(html: string): string {
  return html.replace(
    /<a href="#glossario-termine-(\d+)">([^<]+)<\/a>/g,
    '<button type="button" class="rules-glossary-term" aria-haspopup="dialog" data-glossary-term="$1">$2</button>',
  );
}
