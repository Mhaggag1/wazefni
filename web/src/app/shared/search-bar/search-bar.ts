import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-search-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="search" role="search" (submit)="submit($event)">
      <label class="search-field">
        <span class="visually-hidden">ابحث عن وظيفة</span>
        <svg class="search-icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="m12.8 12.8 3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <input
          class="search-input"
          type="search"
          name="q"
          dir="auto"
          [value]="value()"
          (input)="onInput($event)"
          [attr.placeholder]="placeholder()"
          aria-label="ابحث عن وظيفة"
        />
      </label>
      <button class="btn btn-primary search-btn" type="submit">ابحث</button>
    </form>
  `,
  styles: `
    .search {
      display: flex;
      align-items: stretch;
      gap: 0;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: var(--radius);
      padding: 5px;
      transition:
        border-color 0.15s ease,
        box-shadow 0.15s ease;
    }

    .search:focus-within {
      border-color: var(--brand);
      box-shadow: 0 0 0 3px rgba(14, 91, 69, 0.1);
    }

    .search-field {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1;
      min-width: 0;
      padding-inline: 12px;
    }

    .search-icon {
      flex: none;
      color: var(--faint);
    }

    .search-input {
      flex: 1;
      min-width: 0;
      border: 0;
      padding: 0.5rem 0;
      font: inherit;
      font-size: 0.9375rem;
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
      padding-inline: 1.4rem;
    }

    @media (max-width: 520px) {
      .search {
        flex-direction: column;
        gap: 6px;
      }

      .search-field {
        padding-block: 4px;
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
