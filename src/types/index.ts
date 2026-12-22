export type ItalianSuit = 'coppe' | 'denari' | 'bastoni' | 'spade';
export type Deck =
  | 'Napoletane'
  | 'Bresciane'
  | 'Genovesi'
  | 'Milanesi'
  | 'Spagnole'
  | 'Romagnole'
  | 'Siciliane'
  | 'Piacentine'
  | 'Francesi'
  | 'Tedeschi'
  | 'Speciali';
export type Complexity = 1 | 2 | 3;
export type GameCategory =
  | 'Pesca'
  | 'Prese'
  | 'Rummy'
  | 'Banco'
  | 'Solitario'
  | 'Party'
  | 'Accuse'
  | 'Scarto';

export type CardFace = 'up' | 'down';

export interface TableSetup {
  hand: number;
  handFace?: CardFace;
  handRows?: number;
  table?: number;
  tableLayout?:
    | { kind: 'grid'; columns: number; face: CardFace }
    | { kind: 'piles'; cardsPerPile: number[]; topFace: CardFace };
  deck: boolean;
  deckTopFace?: CardFace;
  briscola?: boolean;
  note: string;
}

export interface ScoreCategory {
  key: string;
  label: string;
  maxPerHand?: number;
  help?: string;
}

export interface GameScoring {
  unit?: 'player' | 'team';
  playerCounts?: number[];
  categories?: ScoreCategory[];
  minimumScore?: number;
  winTarget?: number;
}

export interface Game {
  id: string;
  name: string;
  aliases?: string[];
  deck: Deck;
  italianSuit: ItalianSuit | null;
  suit: string;
  players: [number, number];
  minutes: number;
  complexity: Complexity;
  tagline: string;
  tableSetup: TableSetup;
  category: GameCategory;
  partnerships: boolean;
  related: string[];
  scoring?: GameScoring;
}

export interface GlossaryEntry {
  term: string;
  defn: string;
}

export interface MazzoEntry {
  title: string;
  eyebrow: string;
  blurb: string;
  suits: string[];
  notes: string[];
  composition?: string;
  diffusion?: string;
  classicGames?: string[];
  signatureCard?: { name: string; desc: string };
  trivia?: string;
}

export type MazziData = Record<string, MazzoEntry>;

export interface GameRules {
  id: string;
  contentHtml: string;
  headings: { id: string; title: string; level: 2 | 3 }[];
  [key: string]: unknown;
}
