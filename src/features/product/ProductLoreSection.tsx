import { useState } from 'react';
import type { Product } from '../../types';
import { fictionalDisclaimer, getProductLore } from '../../data/productLore';
import type { StoryLanguage } from '../../data/productLore';

const labels = {
  en: { eyebrow: 'Artifact story', heading: 'Product overview', concept: 'Concept', lore: 'Origin & Lore', abilities: 'Special Abilities', limitations: 'Limitations', language: 'Story language' },
  th: { eyebrow: 'เรื่องราววัตถุ', heading: 'ภาพรวมสินค้า', concept: 'แนวคิด', lore: 'เรื่องราวและที่มา', abilities: 'ความสามารถพิเศษ', limitations: 'ข้อจำกัด', language: 'ภาษาของเรื่องราว' },
} as const;

export function ProductLoreSection({ product }: { product: Product }) {
  const [language, setLanguage] = useState<StoryLanguage>('en');
  return <ProductLoreContent product={product} language={language} onLanguageChange={setLanguage}/>;
}

export function ProductLoreContent({ product, language, onLanguageChange }: { product: Product; language: StoryLanguage; onLanguageChange: (language: StoryLanguage) => void }) {
  const content = getProductLore(product.id);
  const label = labels[language];

  return <section className="product-story-concept" aria-labelledby="product-concept-title" lang={language}>
    {content && <div className="product-story-lore-topline"><span className="product-story-section-label">{label.eyebrow}</span><div className="product-story-language" role="group" aria-label={label.language}><button type="button" lang="en" aria-pressed={language === 'en'} onClick={() => onLanguageChange('en')}>EN</button><button type="button" lang="th" aria-pressed={language === 'th'} onClick={() => onLanguageChange('th')}>ไทย</button></div></div>}
    {!content && <span className="product-story-section-label">The concept</span>}
    <h2 id="product-concept-title">{content ? label.heading : `The story of ${product.name}`}</h2>
    <p>{content ? content.website_description[language] : product.description}</p>
    {content ? <>
      <div className="product-story-copy-block"><h3>{label.concept}</h3><p>{content.concept[language]}</p></div>
      <div className="product-story-lore-accordion">
        <details><summary>{label.lore}</summary><p>{content.lore[language]}</p></details>
        <details><summary>{label.abilities}</summary><ul>{content.abilities.map((ability, index) => <li key={index}>{ability[language]}</li>)}</ul></details>
        <details><summary>{label.limitations}</summary><ul>{content.limitations.map((limitation, index) => <li key={index}>{limitation[language]}</li>)}</ul></details>
      </div>
      <p className="product-story-fictional-note">{fictionalDisclaimer[language]}</p>
    </> : <>{product.abilities && <div className="product-story-copy-block"><h3>Special abilities</h3><p>{product.abilities}</p></div>}{product.notes && <div className="product-story-copy-block"><h3>Creator notes</h3><p>{product.notes}</p></div>}</>}
  </section>;
}
