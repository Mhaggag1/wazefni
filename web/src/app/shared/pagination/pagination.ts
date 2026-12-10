import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (totalPages() > 1) {
      <nav class="pagination" aria-label="التنقل بين الصفحات">
        <button
          type="button"
          class="page-btn"
          [disabled]="page() <= 1"
          (click)="go(page() - 1)"
          aria-label="الصفحة السابقة"
        >
          السابق
        </button>

        @for (item of window(); track item.key) {
          @if (item.label) {
            <button
              type="button"
              class="page-btn page-num"
              [class.current]="item.label === page()"
              [attr.aria-current]="item.label === page() ? 'page' : null"
              (click)="go(item.label)"
            >
              {{ item.label }}
            </button>
          } @else {
            <span class="page-gap" aria-hidden="true">…</span>
          }
        }

        <button
          type="button"
          class="page-btn"
          [disabled]="page() >= totalPages()"
          (click)="go(page() + 1)"
          aria-label="الصفحة التالية"
        >
          التالي
        </button>
      </nav>
    }
  `,
  styles: `
    .pagination {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: var(--s6);
    }

    .page-btn {
      min-width: 34px;
      height: 34px;
      padding: 0 0.6rem;
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--ink-2);
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 500;
      cursor: pointer;
      transition:
        border-color 0.15s ease,
        color 0.15s ease,
        background 0.15s ease;
    }

    .page-btn:hover:not(:disabled) {
      border-color: var(--ink-2);
      color: var(--ink);
    }

    .page-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .page-num {
      padding: 0;
    }

    .page-num.current {
      background: var(--ink);
      border-color: var(--ink);
      color: var(--dark-ink);
    }

    .page-gap {
      padding: 0 4px;
      color: var(--faint);
      font-size: 0.8125rem;
    }
  `,
})
export class PaginationComponent {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly pageChange = output<number>();

  protected readonly window = computed(() => {
    const total = this.totalPages();
    const current = this.page();
    const items: Array<{ key: string; label: number | null }> = [];

    const push = (label: number | null, key: string) => items.push({ key, label });
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);

    push(1, 'first');
    if (start > 2) push(null, 'gap-start');
    for (let index = start; index <= end; index += 1) push(index, `p-${index}`);
    if (end < total - 1) push(null, 'gap-end');
    if (total > 1) push(total, 'last');

    return items;
  });

  protected go(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.page()) return;
    this.pageChange.emit(page);
  }
}
