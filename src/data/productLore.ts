import loreSource from './productLore.json';

export type StoryLanguage = 'en' | 'th';
export type LocalizedText = Record<StoryLanguage, string>;
export type ProductLore = {
  concept: LocalizedText;
  lore: LocalizedText;
  abilities: LocalizedText[];
  limitations: LocalizedText[];
  website_description: LocalizedText;
};

const contentByProductId = new Map<string, ProductLore>(
  loreSource.items.map(item => [item.id, item.draft_content]),
);

export const fictionalDisclaimer: LocalizedText = loreSource.fictional_disclaimer;

// Only the Backend product ID selects editorial content. All trade and ownership fields
// continue to come from the live product returned by the API.
export function getProductLore(productId: string): ProductLore | undefined {
  return contentByProductId.get(productId);
}
