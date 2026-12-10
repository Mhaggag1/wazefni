import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

export interface SearchEvent {
  q: string;
  city: string;
}

@Component({
  selector: 'app-search-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="search" role="search" (submit)="submit($event)">
      <label class="field-part">
        <svg class="ico" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="m12.8 12.8 3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <span class="visually-hidden">ابحث عن وظيفة</span>
        <input
          class="control"
          type="search"
          name="q"
          dir="auto"
          [value]="value()"
          (input)="onInput($event)"
          [attr.placeholder]="placeholder()"
          aria-label="ابحث عن وظيفة"
        />
      </label>

      <span class="divider" aria-hidden="true"></span>

      <label class="field-part city">
        <svg class="ico" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M10 17s5.2-4.6 5.2-8.1A5.2 5.2 0 0 0 10 3.7a5.2 5.2 0 0 0-5.2 5.2C4.8 12.4 10 17 10 17Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <circle cx="10" cy="8.8" r="1.9" fill="none" stroke="currentColor" stroke-width="1.6" />
        </svg>
        <span class="visually-hidden">المدينة</span>
        <input
          class="control"
          type="text"
          name="city"
          dir="auto"
          [value]="city()"
          (input)="onCityInput($event)"
          placeholder="المدينة (اختياري)"
          aria-label="المدينة"
        />
      </label>

      <button class="btn btn-primary search-btn" type="submit">ابحث</button>
    </form>
  `,
  styles: `
    .search {
      display: flex;
      align-items: center;
      gap: 0;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-pill);
      padding: 5px 5px 5px 5px;
      box-shadow: var(--shadow-sm);
      transition:
        border-color 0.15s ease,
        box-shadow 0.15s ease;
    }

    .search:focus-within {
      border-color: var(--brand);
      box-shadow: 0 0 0 3px rgba(20, 168, 0, 0.14);
    }

    .field-part {
      display: flex;
      align-items: center;
      gap: 9px;
      flex: 1 1 55%;
      min-width: 0;
      padding-inline: 14px;
    }

    .field-part.city {
      flex: 1 1 30%;
    }

    .ico {
      flex: none;
      color: var(--muted);
    }

    .control {
      flex: 1;
      min-width: 0;
      border: 0;
      padding: 0.6rem 0;
      font: inherit;
      font-size: 0.9375rem;
      color: var(--ink);
      background: transparent;
    }

    .control:focus {
      outline: none;
    }

    .control::-webkit-search-cancel-button {
      display: none;
    }

    .divider {
      width: 1px;
      align-self: stretch;
      margin-block: 8px;
      background: var(--line);
      flex: none;
    }

    .search-btn {
      flex: none;
      padding-inline: 1.6rem;
      height: 42px;
    }

    @media (max-width: 620px) {
      .search {
        flex-direction: column;
        align-items: stretch;
        gap: 2px;
        border-radius: var(--radius);
        padding: 6px;
      }

      .field-part {
        padding-inline: 10px;
        border-radius: var(--radius-sm);
        background: var(--surface);
      }

      .field-part:focus-within {
        background: var(--surface-2);
      }

      .divider {
        display: none;
      }

      .search-btn {
        width: 100%;
        margin-top: 4px;
      }
    }
  `,
})
export class SearchBarComponent {
  readonly placeholder = input('ابحث بالمسمى الوظيفي أو الشركة');
  readonly value = input('');
  readonly city = input('');

  readonly searched = output<SearchEvent>();

  private readonly q = signal('');
  private readonly cityValue = signal('');

  protected onInput(event: Event): void {
    this.q.set((event.target as HTMLInputElement).value);
  }

  protected onCityInput(event: Event): void {
    this.cityValue.set((event.target as HTMLInputElement).value);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const q = (this.q() || this.value()).trim();
    const city = (this.cityValue() || this.city()).trim();
    this.searched.emit({ q, city });
  }
}
