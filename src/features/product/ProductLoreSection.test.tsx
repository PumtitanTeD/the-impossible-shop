import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import backendProducts from '../../../server/data/products.json';
import loreSource from '../../data/productLore.json';
import { getProductLore } from '../../data/productLore';
import type { Product } from '../../types';
import { ProductLoreContent } from './ProductLoreSection';

const product = backendProducts[0] as Product;
const textFromMarkup = (markup: string) => markup.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

describe('product lore content layer', () => {
  it('matches every Backend seed product by ID with complete bilingual fields', () => {
    const backendIds = backendProducts.map(item => item.id);
    expect(backendIds).toHaveLength(20);
    expect(new Set(backendIds).size).toBe(20);
    expect(loreSource.items.map(item => item.id).sort()).toEqual([...backendIds].sort());

    for (const item of loreSource.items) {
      const content = getProductLore(item.id);
      expect(content).toEqual(item.draft_content);
      for (const language of ['en', 'th'] as const) {
        expect(content?.website_description[language].trim()).not.toBe('');
        expect(content?.concept[language].trim()).not.toBe('');
        expect(content?.lore[language].trim()).not.toBe('');
        expect(content?.abilities.length).toBeGreaterThan(0);
        expect(content?.limitations.length).toBeGreaterThan(0);
        expect(content?.abilities.every(value => value[language].trim())).toBe(true);
        expect(content?.limitations.every(value => value[language].trim())).toBe(true);
      }
    }
    expect(getProductLore('unknown-product')).toBeUndefined();
  });

  it.each(['en', 'th'] as const)('renders the source story and all sections in %s', language => {
    const content = getProductLore(product.id)!;
    const markup = renderToStaticMarkup(<ProductLoreContent product={product} language={language} onLanguageChange={() => {}}/>);
    expect(markup).toContain(`lang="${language}"`);
    expect(markup).toContain(content.website_description[language]);
    expect(markup).toContain(content.lore[language]);
    expect(markup).toContain(content.abilities[0][language]);
    expect(markup).toContain(content.limitations[0][language]);
    expect(markup).toContain('aria-pressed="true"');
    expect(markup.match(/<li>/g)).toHaveLength(content.abilities.length + content.limitations.length);
  });

  it('renders only the matching lore for all 20 products in both languages', () => {
    for (const backendProduct of backendProducts) {
      const content = getProductLore(backendProduct.id)!;
      for (const language of ['en', 'th'] as const) {
        const markup = renderToStaticMarkup(<ProductLoreContent product={backendProduct as Product} language={language} onLanguageChange={() => {}}/>);
        const renderedText = textFromMarkup(markup);
        for (const passage of [content.website_description[language], content.concept[language], content.lore[language], ...content.abilities.map(item => item[language]), ...content.limitations.map(item => item[language])]) {
          expect(renderedText, `${backendProduct.id} ${language}`).toContain(passage);
        }
        expect(markup.match(/<li>/g)).toHaveLength(content.abilities.length + content.limitations.length);
        const other = loreSource.items.find(item => item.id !== backendProduct.id)!;
        expect(renderedText).not.toContain(other.draft_content.website_description[language]);
      }
    }
  });

  it('uses the Backend description only for an ID without lore', () => {
    const submitted = { ...product, id: 'custom-product', description: 'Backend description for this product.' };
    const markup = renderToStaticMarkup(<ProductLoreContent product={submitted} language="en" onLanguageChange={() => {}}/>);
    expect(markup).toContain(submitted.description);
    expect(markup).not.toContain(loreSource.items[0].draft_content.website_description.en);
    expect(markup).not.toContain('Special Abilities');
  });
});
