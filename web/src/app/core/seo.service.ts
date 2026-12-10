import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../environments/environment';

export interface PageSeo {
  title: string;
  description: string;
  /** المسار بدون الدومين، مثال: /jobs/angular-dev-abc123 */
  path?: string;
  noindex?: boolean;
  type?: 'website' | 'article' | 'job';
  jsonLd?: Record<string, unknown> | null;
}

const SITE_NAME = 'وظّفني';
const JSON_LD_ID = 'wazefni-jsonld';
const CANONICAL_ID = 'wazefni-canonical';
const OG_IMAGE = '/brand/og-image.png';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  setPage(seo: PageSeo): void {
    const fullTitle = seo.title.includes(SITE_NAME) ? seo.title : `${seo.title} | ${SITE_NAME}`;
    this.title.setTitle(fullTitle);
    this.meta.updateTag({ name: 'description', content: seo.description });
    this.meta.updateTag({
      name: 'robots',
      content: seo.noindex ? 'noindex, follow' : 'index, follow',
    });

    // Open Graph / Twitter — مهمة للمشاركة على السوشيال
    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({ property: 'og:description', content: seo.description });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:type', content: seo.type === 'article' ? 'article' : 'website' });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ property: 'og:image', content: `${environment.siteUrl}${OG_IMAGE}` });
    this.meta.updateTag({ property: 'og:image:width', content: '1200' });
    this.meta.updateTag({ property: 'og:image:height', content: '630' });
    this.meta.updateTag({ name: 'twitter:image', content: `${environment.siteUrl}${OG_IMAGE}` });
    this.meta.updateTag({
      property: 'og:image:alt',
      content: 'وظّفني — وظائف مصر والخليج في مكان واحد',
    });

    const path = seo.path ?? this.currentPath();
    const canonicalUrl = `${environment.siteUrl}${path}`;
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.setCanonical(canonicalUrl);
    this.setJsonLd(seo.jsonLd ?? null);
  }

  private currentPath(): string {
    const location = this.document.location;
    return location ? location.pathname + (location.search || '') : '/';
  }

  private setCanonical(url: string): void {
    let link = this.document.getElementById(CANONICAL_ID) as HTMLLinkElement | null;
    if (!link) {
      link = this.document.createElement('link');
      link.id = CANONICAL_ID;
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = url;
  }

  private setJsonLd(data: Record<string, unknown> | null): void {
    const existing = this.document.getElementById(JSON_LD_ID);
    if (existing) existing.remove();
    if (!data) return;

    const script = this.document.createElement('script');
    script.id = JSON_LD_ID;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(data);
    this.document.head.appendChild(script);
  }
}
