import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-search-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="search" role="search" (submit)="submit($event)">
      <svg class="search-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          fill="currentColor"
          d="M10 2a8 8 0 1 0 4.9 14.32l4.39 4.39 1.42-1.42-4.39-4.39A8 8 0 0 0 10 2Zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z"
        />
      </svg>
      <input
        class="search-input"
        type="search"
        name="q"
        [value]="value()"
        (input)="onInput($event)"
        [attr.placeholder]="placeholder()"
        aria-label="ابحث عن وظيفة"
      />
      <button class="btn btn-primary search-btn" type="submit">ابحث</button>
    </form>
  `,
  styles: `
    .search {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.4rem 0.4rem 0.4rem 1rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 999px;
      box-shadow: 0 14px 34px -22px rgba(16, 22, 19, 0.4);
    }

    .search:focus-within {
      border-color: var(--primary);
      box-shadow: 0 0 0 4px rgba(15, 122, 95, 0.12);
    }

    .search-icon {
      flex: none;
      color: var(--muted);
    }

    .search-input {
      flex: 1;
      min-width: 0;
      border: 0;
      padding: 0.6rem 0.25rem;
      font: inherit;
      font-size: 1rem;
      color: var(--ink);
      background: transparent;
    }

    .search-input:focus {
      outline: none;
    }

    .search-input::-webkit-search-cancel-button {
      display: none;
    }

    .search-btn {
      flex: none;
    }

    @media (max-width: 520px) {
      .search {
        border-radius: 16px;
        padding: 0.4rem;
        flex-wrap: wrap;
      }

      .search-icon {
        margin-inline-start: 0.5rem;
      }

      .search-btn {
        width: 100%;
      }
    }
  `,
})
export class SearchBarComponent {
  readonly initial = input<string>('');
  readonly placeholder = input<string>('ابحث بالمسمى الوظيفي أو الشركة...');
  readonly searched = output<string>();

  protected readonly value = signal('');

  constructor() {
    effect(() => {
      this.value.set(this.initial());
    });
  }

  protected onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.searched.emit(this.value().trim());
  }
}
