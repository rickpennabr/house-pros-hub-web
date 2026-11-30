import { DOCS_PAGES } from './content';
import { DOCS_NAV, docsPath } from './nav';

/** Docs wrap stories in curly quotes. The model should read the words, not the decoration. */
function teachable(text: string): string {
  return text.replace(/[\u201C\u201D]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Hub Docs for ProBot's system prompt: each page's lead, story, steps, and the screen to open.
 * Facts about how the Hub works — not about any one customer's CRM data.
 */
export function hubDocsBrief(locale = 'en'): string {
  const lines: string[] = [
    'Hub Docs (how the product works). Teach only from the pages below. Do not invent a button, a menu, a count, a name, or an amount that is not written here.',
  ];

  for (const section of DOCS_NAV) {
    lines.push(`${section.label}:`);
    for (const page of section.pages) {
      const full = DOCS_PAGES.find((item) => item.slug === page.slug);
      if (!full) continue;
      const path = docsPath(locale, page.slug);
      lines.push(`- ${page.title} (${path}): ${teachable(full.lead)}`);
      for (const beat of full.sections) {
        lines.push(`  ${beat.title}. ${teachable(beat.story)}`);
        if (beat.steps?.length) {
          lines.push(`  Steps: ${beat.steps.map((step, index) => `${index + 1}. ${step}`).join(' ')}`);
        }
        const screens = [...new Set((beat.links ?? []).map((link) => link.href))];
        if (screens.length) lines.push(`  Screen: ${screens.join(', ')}`);
      }
    }
  }

  lines.push('Help & Support FAQ/contact: /help. Full guides: /docs.');
  return lines.join('\n');
}
