import { DOCUMENT } from '@angular/common';
import { Injectable, inject, makeStateKey, REQUEST, TransferState } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../environments/environment';
import { readEnv, stripTrailingSlash } from './runtime-env';

export interface PageSeo {
  title: string;
  description: string;
  /** المسار بدون الدومين، مثال: /jobs/angular-dev-abc123 */
  path?: string;
  noindex?: boolean;
  type?: 'website' | 'article' | 'job';
  jsonLd?: Record<string, unknown> | null;
  /** صورة المشاركة — مسار نسبي أو رابط كامل. الافتراضي صورة الموقع العامة. */
  image?: string;
  imageAlt?: string;
}

const SITE_NAME = 'وظّفني';
const SITE_DESCRIPTION = 'وظّفني بيجمع إعلانات الوظائف من مصادر متعددة ويرتّبها في مكان واحد.';
const JSON_LD_ID = 'wazefni-jsonld';
const CANONICAL_ID = 'wazefni-canonical';
const OG_IMAGE = '/brand/og-image.png';
const SITE_BASE_KEY = makeStateKey<string>('wazefni-site-base');

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly request = inject(REQUEST, { optional: true });
  private readonly transfer = inject(TransferState, { optional: true });

  /**
   * أصل الموقع المستخدم في canonical و og:url.
   *
   * في الـ SSR بنستخدم SITE_URL لو موجود (وقت ربط الدومين الجديد)،
   * وإلا أصل الطلب نفسه — يعني الدومين الحالي اللي الموقع شغال عليه فعلاً.
   * القيمة بتتنقل للمتصفح عبر TransferState عشان canonical ميتغيّرش بعد الترطيب.
   */
  private readonly base = this.resolveBase();

  /** أصل الموقع الحالي — بيستخدمه بناء الـ structured data. */
  get siteUrl(): string {
    return this.base;
  }

  setPage(seo: PageSeo): void {
    const fullTitle = seo.title.includes(SITE_NAME) ? seo.title : `${seo.title} | ${SITE_NAME}`;
    const description = seo.description || SITE_DESCRIPTION;
    const path = seo.path ?? this.currentPath();
    const canonicalUrl = `${this.base}${path}`;
    const imageUrl = seo.image
      ? seo.image.startsWith('http')
        ? seo.image
        : `${this.base}${seo.image}`
      : `${this.base}${OG_IMAGE}`;
    const imageAlt = seo.imageAlt ?? 'وظّفني — وظائف مصر والخليج في مكان واحد';

    this.title.setTitle(fullTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({
      name: 'robots',
      content: seo.noindex || this.isPreview() ? 'noindex, follow' : 'index, follow',
    });

    // Open Graph — مهمة للمشاركة على السوشيال وفي نتائج البحث
    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:locale', content: 'ar_EG' });
    this.meta.updateTag({ property: 'og:type', content: seo.type === 'article' ? 'article' : 'website' });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ property: 'og:image', content: imageUrl });
    this.meta.updateTag({ property: 'og:image:width', content: '1200' });
    this.meta.updateTag({ property: 'og:image:height', content: '630' });
    this.meta.updateTag({ property: 'og:image:alt', content: imageAlt });

    // Twitter card
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: fullTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({ name: 'twitter:image', content: imageUrl });

    this.setCanonical(canonicalUrl);
    this.setJsonLd(seo.jsonLd ?? null);
  }

  private resolveBase(): string {
    const cached = this.transfer?.get(SITE_BASE_KEY, null);
    if (cached) return cached;

    const fromEnv = readEnv('SITE_URL');
    const base = stripTrailingSlash(fromEnv ?? this.requestOrigin() ?? environment.siteUrl);
    this.transfer?.set(SITE_BASE_KEY, base);
    return base;
  }

  /**
   * نسخ المعاينة (deploy preview / branch deploy) مبتتفهرسش عشان ماتنافسش
   * النسخة الإنتاجية في نتائج البحث.
   */
  private isPreview(): boolean {
    const context = readEnv('CONTEXT');
    if (context === 'deploy-preview' || context === 'branch-deploy') return true;
    const host = this.requestHost();
    return !!host && host.includes('--') && host.endsWith('.netlify.app');
  }

  private requestHost(): string | null {
    if (this.request) {
      try {
        return new URL(this.request.url).hostname;
      } catch {
        return null;
      }
    }
    return this.document?.location?.hostname ?? null;
  }

  private requestOrigin(): string | null {
    if (!this.request) return null;
    try {
      return new URL(this.request.url).origin;
    } catch {
      return null;
    }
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
    // لازم نهرب "<" عشان أي وصف فيه </script> ميقفلش الوسم ويكسر الصفحة
    script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
    this.document.head.appendChild(script);
  }
}
