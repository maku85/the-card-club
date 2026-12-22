import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { remark } from 'remark';
import gfm from 'remark-gfm';
import html from 'remark-html';

import gamesData from '@/data/games.json';
import glossaryData from '@/data/glossary.json';
import mazziData from '@/data/mazzi.json';
import type { Game, GameRules, GlossaryEntry, MazziData } from '@/types';
import { remarkGlossary, renderGlossaryButtons } from './rules-glossary';

const rulesDirectory = path.join(process.cwd(), 'src/data/rules');

function slugifyHeading(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&amp;/g, ' e ')
    .replace(/&quot;|&#39;|&apos;/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-');
}

export function getGames(): Game[] {
  return gamesData as Game[];
}

export function getGlossary(): GlossaryEntry[] {
  return glossaryData as GlossaryEntry[];
}

export function getMazzi(): MazziData {
  return mazziData;
}

export async function getGameRules(id: string): Promise<GameRules | null> {
  const fullPath = path.join(rulesDirectory, `${id}.md`);

  if (!fs.existsSync(fullPath)) {
    return null;
  }

  const fileContents = fs.readFileSync(fullPath, 'utf8');
  const { data, content } = matter(fileContents);

  const processedContent = await remark()
    .use(gfm)
    .use(remarkGlossary, getGlossary())
    .use(html)
    .process(content);
  const usedIds = new Set<string>();
  const headings: GameRules['headings'] = [];
  const contentHtml = renderGlossaryButtons(processedContent.toString()).replace(
    /<h([23])>([\s\S]*?)<\/h\1>/g,
    (_, rawLevel: string, titleHtml: string) => {
      const title = titleHtml
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .trim();
      const baseId = slugifyHeading(titleHtml) || 'sezione';
      let id = baseId;
      let duplicate = 2;

      while (usedIds.has(id)) {
        id = `${baseId}-${duplicate}`;
        duplicate += 1;
      }

      usedIds.add(id);
      const level = Number(rawLevel) as 2 | 3;
      headings.push({ id, title, level });
      return `<h${rawLevel} id="${id}">${titleHtml}</h${rawLevel}>`;
    },
  );

  return {
    id,
    ...data,
    contentHtml,
    headings,
  };
}
