import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type ConsentChoice = 'pending' | 'accepted' | 'rejected';

const STORAGE_KEY = 'wazefni:consent:v1';

/**
 * إدارة موافقة الكوكيز.
 * - SSR: بيفضل pending ومفيش أي إعلانات أو سكربتات خارجية بتتحمّل.
 * - المتصفح: بيقرأ الاختيار من localStorage، والإعلانات بتتحمّل فقط لو accepted.
 */
@Injectable({ providedIn: 'root' })
export class ConsentService {
  private readonly platformId = inject(PLATFORM_ID);
  private loaded = false;

  readonly choice = signal<ConsentChoice>('pending');

  load(): void {
    if (this.loaded || !isPlatformBrowser(this.platformId)) return;
    this.loaded = true;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'accepted' || stored === 'rejected') this.choice.set(stored);
    } catch {
      // التخزين ممكن يكون مقفول (private mode) — بنكمّل عادي
    }
  }

  accept(): void {
    this.setChoice('accepted');
  }

  reject(): void {
    this.setChoice('rejected');
  }

  /** إعادة فتح البانر من فوتر الموقع */
  reopen(): void {
    this.choice.set('pending');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // تجاهل
    }
  }

  private setChoice(choice: Exclude<ConsentChoice, 'pending'>): void {
    this.choice.set(choice);
    try {
      localStorage.setItem(STORAGE_KEY, choice);
    } catch {
      // تجاهل
    }
  }
}
