import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { JobCard } from './models';

const SAVED_KEY = 'wazefni.saved.v1';
const APPLIED_KEY = 'wazefni.applied.v1';

/**
 * الوظائف المحفوظة والمتقدَّم عليها — محفوظة في المتصفح نفسه (localStorage).
 * مفيش تسجيل دخول ولا مزامنة بين الأجهزة في النسخة دي.
 */
@Injectable({ providedIn: 'root' })
export class SavedJobsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly savedState = signal<JobCard[]>([]);
  private readonly appliedState = signal<string[]>([]);
  private loaded = false;

  readonly saved = this.savedState.asReadonly();
  readonly applied = this.appliedState.asReadonly();
  readonly savedCount = computed(() => this.savedState().length);

  constructor() {
    if (!this.isBrowser) return;

    this.savedState.set(this.read<JobCard[]>(SAVED_KEY, []));
    this.appliedState.set(this.read<string[]>(APPLIED_KEY, []));
    this.loaded = true;

    effect(() => {
      if (!this.loaded) return;
      this.write(SAVED_KEY, this.savedState());
      this.write(APPLIED_KEY, this.appliedState());
    });
  }

  isSaved(slug: string): boolean {
    return this.savedState().some((job) => job.slug === slug);
  }

  isApplied(slug: string): boolean {
    return this.appliedState().includes(slug);
  }

  toggle(job: JobCard): void {
    const exists = this.isSaved(job.slug);
    this.savedState.update((jobs) =>
      exists ? jobs.filter((item) => item.slug !== job.slug) : [job, ...jobs],
    );
  }

  markApplied(slug: string): void {
    if (this.isApplied(slug)) return;
    this.appliedState.update((slugs) => [slug, ...slugs]);
  }

  unmarkApplied(slug: string): void {
    this.appliedState.update((slugs) => slugs.filter((item) => item !== slug));
  }

  remove(slug: string): void {
    this.savedState.update((jobs) => jobs.filter((job) => job.slug !== slug));
  }

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // المتصفح ممكن يمنع التخزين (وضع خاص) — بنكمل من غير حفظ
    }
  }
}
