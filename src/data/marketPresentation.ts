import type { MarketId, Product } from '../types';

type Theme = { label: string; keywords: readonly string[] };
export type MarketPresentation = {
  headline: string;
  lead: string;
  guideNote: string;
  collectionTitle: string;
  collectionLead: string;
  themes: readonly Theme[];
};

// Editorial copy and keyword themes only. Market names, creators, prices and
// products remain sourced from the API. Themes match actual product text and
// do not pretend to be a category field in the database.
export const marketOrder: MarketId[] = ['fantasy', 'historical', 'space', 'future'];
export const marketPresentation: Record<MarketId, MarketPresentation> = {
  fantasy: {
    headline: 'Curated Expedition',
    lead: 'Mythical creations for real life. Step into enchanted realms.',
    guideNote: 'Follow the curious paths through living forests, forgotten kingdoms and artifacts with stories of their own.',
    collectionTitle: 'The Enchanted Realms Collection',
    collectionLead: 'Discover the artifacts that bring impossible kingdoms a little closer.',
    themes: [
      { label: 'Magical Artifacts', keywords: ['compass', 'crown', 'blade'] },
      { label: 'Mythical Companions', keywords: ['dragon'] },
      { label: 'Realms & Maps', keywords: ['kingdom', 'atlas'] },
      { label: 'Spells & Light', keywords: ['lantern', 'flame', 'light'] },
    ],
  },
  historical: {
    headline: 'Timeless Treasures Reborn',
    lead: 'Lost civilizations. Real stories. Extraordinary creations from the turning points of history.',
    guideNote: 'Trace the inventions, agreements and discoveries of timelines that almost became our own.',
    collectionTitle: 'The Great Empires Collection',
    collectionLead: 'Iconic artifacts and imagined histories, gathered across the ages.',
    themes: [
      { label: 'Ancient Worlds', keywords: ['empire', 'world', 'library'] },
      { label: 'Lost Civilizations', keywords: ['sunken', 'vanished', 'centuries'] },
      { label: 'Royalty & Empires', keywords: ['empire', 'treaty'] },
      { label: 'Inventions', keywords: ['clockwork', 'telegraph', 'watch'] },
      { label: 'Cultural Treasures', keywords: ['library', 'parchment', 'treaty'] },
    ],
  },
  space: {
    headline: 'Curated Expedition',
    lead: 'Beyond borders into possibility. Extraordinary creations from across the stars.',
    guideNote: 'From quiet orbital instruments to fragments of distant worlds, every object invites another voyage.',
    collectionTitle: 'The Stellar Expeditions Collection',
    collectionLead: 'Artifacts and technologies from the edge of the map.',
    themes: [
      { label: 'Cosmic Artifacts', keywords: ['nebula', 'comet', 'crystal'] },
      { label: 'Space Navigation', keywords: ['beacon', 'signal', 'guide'] },
      { label: 'Orbital Habitats', keywords: ['moon', 'garden'] },
      { label: 'Gravity & Matter', keywords: ['gravity', 'fragment'] },
    ],
  },
  future: {
    headline: "Tomorrow's Ideas Today",
    lead: 'Cutting-edge technology, visionary concepts, and creations from possible futures.',
    guideNote: 'Explore objects that imagine new ways to remember, create, inhabit and experience tomorrow.',
    collectionTitle: 'The Future Collection',
    collectionLead: 'A global showcase of visionary creations.',
    themes: [
      { label: 'Tomorrow’s Visions', keywords: ['tomorrow', 'hourglass'] },
      { label: 'Wearable Ideas', keywords: ['ribbon', 'weave'] },
      { label: 'Smart Habitats', keywords: ['garden', 'ecosystem', 'flowers'] },
      { label: 'Cyber Lifestyle', keywords: ['memory', 'aurora', 'echo', 'sound'] },
    ],
  },
};

export function matchesMarketTheme(product: Product, theme: Theme): boolean {
  const text = `${product.name} ${product.description}`.toLocaleLowerCase();
  return theme.keywords.some(keyword => text.includes(keyword));
}
