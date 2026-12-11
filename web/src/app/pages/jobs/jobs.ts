import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/api.service';
import { formatNumber, employmentLabel } from '../../core/format';
import { Category, CityCount, JobListResponse } from '../../core/models';
import { SeoService } from '../../core/seo.service';
import { AdSlotComponent } from '../../shared/ad-slot/ad-slot';
import { AlertCaptureComponent } from '../../shared/alert-capture/alert-capture';
import { JobCardComponent } from '../../shared/job-card/job-card';
import { PaginationComponent } from '../../shared/pagination/pagination';

interface FilterState {
  q: string;
  city: string;
  category: string;
  type: string;
  skill: string;
  remote: boolean;
  remoteRegion: string;
  salaryMin: string;
  postedWithin: string;
  sort: string;
}

interface FilterChip {
  key: keyof FilterState;
  label: string;
  patch: Record<string, string | null>;
}

const EMPTY_FILTERS: FilterState = {
  q: '',
  city: '',
  category: '',
  type: '',
  skill: '',
  remote: false,
  remoteRegion: '',
  salaryMin: '',
  postedWithin: '',
  sort: 'relevant',
};

const EMPLOYMENT_OPTIONS = [
  { value: 'full-time', label: 'دوام كامل' },
  { value: 'part-time', label: 'دوام جزئي' },
  { value: 'contract', label: 'عقد مؤقت' },
  { value: 'internship', label: 'تدريب' },
  { value: 'freelance', label: 'عمل حر' },
];

const POSTED_OPTIONS = [
  { value: '1', label: 'آخر ٢٤ ساعة' },
  { value: '3', label: 'آخر ٣ أيام' },
  { value: '7', label: 'آخر أسبوع' },
  { value: '14', label: 'آخر أسبوعين' },
  { value: '30', label: 'آخر شهر' },
];

const SALARY_OPTIONS = [5_000, 10_000, 15_000, 25_000, 40_000];

const REMOTE_REGION_OPTIONS = [
  { value: 'worldwide', label: 'عالمي — من أي مكان' },
  { value: 'mena', label: 'الشرق الأوسط وشمال أفريقيا' },
  { value: 'gulf', label: 'الخليج' },
  { value: 'emea', label: 'أوروبا والشرق الأوسط وأفريقيا' },
  { value: 'apac', label: 'آسيا والمحيط الهادئ' },
  { value: 'americas', label: 'الأمريكتين' },
];

@Component({
  selector: 'app-jobs',
  imports: [RouterLink, JobCardComponent, PaginationComponent, AdSlotComponent, AlertCaptureComponent],
  templateUrl: './jobs.html',
  styleUrl: './jobs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobsPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly list = input<JobListResponse | null>(null);

  protected readonly filters = signal<FilterState>(EMPTY_FILTERS);
  protected readonly categories = signal<Category[]>([]);
  protected readonly cities = signal<CityCount[]>([]);
  protected readonly showFilters = signal(false);
  protected readonly searchDraft = signal('');

  protected readonly employmentOptions = EMPLOYMENT_OPTIONS;
  protected readonly postedOptions = POSTED_OPTIONS;
  protected readonly salaryOptions = SALARY_OPTIONS;
  protected readonly remoteRegionOptions = REMOTE_REGION_OPTIONS;
  protected readonly formatNumber = formatNumber;
  protected readonly apiUrl = environment.apiUrl;

  protected readonly activeCategory = computed(() => {
    const slug = this.filters().category;
    return this.categories().find((category) => category.slug === slug) ?? null;
  });

  protected readonly heading = computed(() => {
    const filters = this.filters();
    if (filters.q) return `نتائج البحث عن «${filters.q}»`;
    if (this.activeCategory()) return `وظائف ${this.activeCategory()!.name}`;
    if (filters.remoteRegion) {
      const label = REMOTE_REGION_OPTIONS.find((option) => option.value === filters.remoteRegion);
      return `وظائف ريموت — ${label?.label ?? filters.remoteRegion}`;
    }
    if (filters.remote) return 'وظائف عن بُعد';
    if (filters.city) return `وظائف في ${filters.city}`;
    return 'كل الوظائف';
  });

  protected readonly totalLabel = computed(() => {
    const total = this.list()?.meta.total;
    if (total === undefined) return 'جاري التحميل...';
    if (total === 0) return 'لسه مفيش إعلانات';
    return `${formatNumber(total)} وظيفة متاحة`;
  });

  /** سطر تحت العنوان — بيتغيّر لما القاعدة تبقى فاضية بدل ما نعرض "٠ وظيفة" */
  protected readonly pageSub = computed(() =>
    this.list()?.meta.total === 0
      ? 'الموقع بيعرض الإعلانات اللي بتيجي من المصادر بس — أول ما تنزل وظائف حقيقية هتظهر هنا.'
      : `${this.totalLabel()} — محدّثة أوتوماتيك من مصادر متعددة.`,
  );

  protected readonly page = computed(() => this.list()?.meta.page ?? 1);
  protected readonly totalPages = computed(() => this.list()?.meta.totalPages ?? 1);

  protected readonly chips = computed<FilterChip[]>(() => {
    const filters = this.filters();
    const chips: FilterChip[] = [];

    if (filters.q) chips.push({ key: 'q', label: `بحث: ${filters.q}`, patch: { q: null } });
    if (filters.city) chips.push({ key: 'city', label: filters.city, patch: { city: null } });
    if (filters.skill) chips.push({ key: 'skill', label: filters.skill, patch: { skill: null } });
    if (filters.type) {
      chips.push({
        key: 'type',
        label: employmentLabel(filters.type) ?? filters.type,
        patch: { type: null },
      });
    }
    if (filters.remote) chips.push({ key: 'remote', label: 'عن بُعد', patch: { remote: null } });
    if (filters.remoteRegion) {
      const label = REMOTE_REGION_OPTIONS.find((option) => option.value === filters.remoteRegion);
      chips.push({
        key: 'remoteRegion',
        label: `ريموت ${label?.label ?? filters.remoteRegion}`,
        patch: { remoteRegion: null },
      });
    }
    if (filters.salaryMin) {
      chips.push({
        key: 'salaryMin',
        label: `من ${formatNumber(Number(filters.salaryMin))}`,
        patch: { salaryMin: null },
      });
    }
    if (filters.postedWithin) {
      const option = POSTED_OPTIONS.find((item) => item.value === filters.postedWithin);
      chips.push({
        key: 'postedWithin',
        label: option?.label ?? filters.postedWithin,
        patch: { postedWithin: null },
      });
    }

    return chips;
  });

  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, query]) => {
        const state = this.readFilters(params, query);
        this.filters.set(state);
        this.searchDraft.set(state.q);
      });

    effect(() => {
      const data = this.list();
      const filters = this.filters();
      const category = this.activeCategory();
      const filtered = Boolean(
        filters.q ||
          filters.city ||
          filters.skill ||
          filters.type ||
          filters.remote ||
          filters.remoteRegion ||
          filters.salaryMin ||
          filters.postedWithin,
      );

      const description = data
        ? `${formatNumber(data.meta.total)} وظيفة ${
            category ? `في ${category.name}` : ''
          } محدّثة أوتوماتيك من مصادر متعددة، مع فلترة بالمدينة والمرتب ونوع الدوام.`
        : 'تصفح إعلانات الوظائف المجمّعة من مصادر متعددة في مكان واحد.';

      this.seo.setPage({
        title: category ? `وظائف ${category.name}` : this.heading(),
        description,
        path: category ? `/category/${category.slug}` : '/jobs',
        noindex: filtered || this.page() > 1,
      });
    });

    this.api
      .getCategories()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (categories) => this.categories.set(categories), error: () => {} });

    this.api
      .getCities()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (cities) => this.cities.set(cities), error: () => {} });
  }

  protected onSearch(event: Event): void {
    event.preventDefault();
    this.update({ q: this.searchDraft().trim() || null });
  }

  protected onSearchInput(event: Event): void {
    this.searchDraft.set((event.target as HTMLInputElement).value);
  }

  protected pick(key: keyof FilterState, value: string): void {
    this.update({ [key]: value || null });
  }

  protected toggleRemote(): void {
    this.update({ remote: this.filters().remote ? null : 'true' });
  }

  protected changeCategory(value: string): void {
    const queryParams = this.cleanQuery({ category: null, page: null });
    if (value) {
      void this.router.navigate(['/category', value], { queryParams });
    } else {
      void this.router.navigate(['/jobs'], { queryParams });
    }
  }

  protected removeChip(chip: FilterChip): void {
    if (chip.key === 'category') {
      this.changeCategory('');
      return;
    }
    this.update(chip.patch);
  }

  protected reset(): void {
    const queryParams = this.cleanQuery({
      q: null,
      city: null,
      skill: null,
      type: null,
      remote: null,
      remoteRegion: null,
      salaryMin: null,
      postedWithin: null,
      page: null,
      sort: null,
    });
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }

  protected changePage(page: number): void {
    this.update({ page: page > 1 ? String(page) : null });
  }

  private update(patch: Record<string, string | number | null>): void {
    const queryParams = this.cleanQuery(patch);
    if (!('page' in patch)) delete queryParams['page'];
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }

  private cleanQuery(patch: Record<string, string | number | null>): Record<string, string> {
    const queryParams: Record<string, string> = { ...this.route.snapshot.queryParams };

    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === undefined || value === '' || value === 'false') {
        delete queryParams[key];
      } else {
        queryParams[key] = String(value);
      }
    }

    return queryParams;
  }

  private readFilters(params: ParamMap, query: ParamMap): FilterState {
    return {
      q: query.get('q') ?? '',
      city: query.get('city') ?? '',
      category: params.get('slug') ?? query.get('category') ?? '',
      type: query.get('type') ?? '',
      skill: query.get('skill') ?? '',
      remote: query.get('remote') === 'true',
      remoteRegion: query.get('remoteRegion') ?? '',
      salaryMin: query.get('salaryMin') ?? '',
      postedWithin: query.get('postedWithin') ?? '',
      sort: query.get('sort') ?? 'relevant',
    };
  }
}
