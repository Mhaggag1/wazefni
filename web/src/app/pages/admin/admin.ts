import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { AdminStats } from '../../core/models';
import { formatNumber } from '../../core/format';
import { SeoService } from '../../core/seo.service';

/**
 * لوحة تحكم صغيرة — قراءة بس.
 *
 * التوكن بيتكتب هنا ويفضل في الذاكرة بس: مفيش localStorage ولا كوكيز ولا
 * في الـ URL. يعني لو الصفحة اتعملها refresh لازم تدخله تاني — وده مقصود.
 * الصفحة نفسها مش محمية (زي أي صفحة)، المحمي هو الـ API: من غير توكن صحيح
 * مش بيرجع أي بيانات.
 */
@Component({
  selector: 'app-admin',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <h1>لوحة التحكم</h1>
        <p class="page-sub">قراءة بس — أرقام الكتالوج وآخر تشغيل للسحب.</p>
      </div>
    </section>

    <section class="container section">
      @if (!stats()) {
        <form class="panel panel-pad gate" (submit)="connect($event)">
          <label class="field-label" for="admin-token">توكن الإدارة</label>
          <input
            id="admin-token"
            class="input"
            type="password"
            dir="ltr"
            autocomplete="off"
            spellcheck="false"
            [value]="token()"
            (input)="token.set($any($event.target).value)"
            placeholder="x-admin-token"
          />
          <button class="btn btn-primary" type="submit" [disabled]="loading()">
            {{ loading() ? 'جاري التحقق...' : 'دخول' }}
          </button>
          @if (error()) {
            <p class="err" role="alert">{{ error() }}</p>
          }
          <p class="note">
            التوكن بيتحفظ في الذاكرة بس — مفيش تخزين في المتصفح، ومش بيتبعت في الـ URL.
          </p>
        </form>
      } @else {
        <div class="toolbar">
          <span class="stamp">
            آخر تحديث: <bdi dir="ltr">{{ updatedAt() }}</bdi>
          </span>
          <div class="actions">
            <button class="btn btn-soft btn-sm" type="button" (click)="refresh()" [disabled]="loading()">
              {{ loading() ? 'جاري التحديث...' : 'تحديث' }}
            </button>
            <button class="btn-link" type="button" (click)="signOut()">خروج</button>
          </div>
        </div>

        @if (error()) {
          <div class="alert alert-danger" role="alert">{{ error() }}</div>
        }

        <div class="cards">
          <div class="card">
            <span>إجمالي الوظائف</span>
            <strong>{{ formatNumber(data()!.jobs.total) }}</strong>
          </div>
          <div class="card">
            <span>نزلت آخر ٢٤ ساعة</span>
            <strong>{{ formatNumber(data()!.jobs.newToday) }}</strong>
          </div>
          <div class="card">
            <span>منتهية (expiresAt فات)</span>
            <strong>{{ formatNumber(data()!.jobs.expired) }}</strong>
          </div>
          <div class="card">
            <span>قديمة (مشوفناهاش ٧ أيام)</span>
            <strong>{{ formatNumber(data()!.jobs.stale) }}</strong>
          </div>
          <div class="card">
            <span>الشركات</span>
            <strong>{{ formatNumber(data()!.companies.total) }}</strong>
          </div>
          <div class="card">
            <span>تنبيهات مؤكدة</span>
            <strong>{{ formatNumber(data()!.alerts.confirmed) }}</strong>
          </div>
        </div>

        <div class="panel panel-pad">
          <h2>الوظائف حسب المصدر</h2>
          <table class="table">
            <thead>
              <tr>
                <th>المصدر</th>
                <th>وظائف</th>
                <th>آخر تشغيل</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              @for (source of data()!.sources; track source.key) {
                <tr>
                  <td>
                    <strong>{{ source.name }}</strong>
                    <span class="key" dir="ltr">{{ source.key }}</span>
                  </td>
                  <td>{{ formatNumber(source.jobs) }}</td>
                  <td dir="ltr">{{ source.lastRunAt ? (source.lastRunAt | date: 'dd/MM HH:mm') : '—' }}</td>
                  <td>
                    @if (source.lastStatus) {
                      <span class="pill" [class.ok]="source.lastStatus === 'ok'">
                        {{ source.lastStatus }}
                      </span>
                    } @else {
                      <span class="muted">—</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="panel panel-pad">
          <h2>آخر تشغيل للسحب</h2>
          @if (data()!.ingest.lastRun; as run) {
            <dl class="facts">
              <div>
                <dt>بدأ</dt>
                <dd dir="ltr">{{ run.startedAt | date: 'dd/MM/yyyy HH:mm:ss' }}</dd>
              </div>
              <div>
                <dt>المدة</dt>
                <dd>{{ duration(run.durationMs) }}</dd>
              </div>
              <div>
                <dt>النتيجة</dt>
                <dd>
                  <span class="pill" [class.ok]="run.ok">{{ run.ok ? 'نجح' : 'فيه أخطاء' }}</span>
                </dd>
              </div>
              <div>
                <dt>اتضاف / اتحدّث</dt>
                <dd>{{ formatNumber(run.created) }} / {{ formatNumber(run.updated) }}</dd>
              </div>
              <div>
                <dt>مكرر / أخطاء</dt>
                <dd>{{ formatNumber(run.duplicates) }} / {{ formatNumber(run.errors) }}</dd>
              </div>
              <div>
                <dt>اتشغّل منين</dt>
                <dd>{{ run.trigger }}</dd>
              </div>
            </dl>

            @if (run.error) {
              <p class="err">خطأ: <bdi dir="ltr">{{ run.error }}</bdi></p>
            }

            @if (run.sources?.length) {
              <table class="table">
                <thead>
                  <tr>
                    <th>المصدر</th>
                    <th>اتجاب</th>
                    <th>جديد</th>
                    <th>اتحدّث</th>
                    <th>مكرر</th>
                    <th>مدة</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of run.sources; track item.source) {
                    <tr>
                      <td>
                        <strong>{{ item.source }}</strong>
                        @if (item.message) {
                          <span class="key">{{ item.message }}</span>
                        }
                      </td>
                      <td>{{ formatNumber(item.fetched) }}</td>
                      <td>{{ formatNumber(item.created) }}</td>
                      <td>{{ formatNumber(item.updated) }}</td>
                      <td>{{ formatNumber(item.duplicates) }}</td>
                      <td dir="ltr">{{ duration(item.durationMs) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          } @else {
            <p class="muted">مفيش تشغيل مسجّل لحد دلوقتي.</p>
          }
        </div>

        <div class="panel panel-pad">
          <h2>تنبيهات الإيميل</h2>
          <dl class="facts">
            <div>
              <dt>في انتظار التأكيد</dt>
              <dd>{{ formatNumber(data()!.alerts.pending) }}</dd>
            </div>
            <div>
              <dt>مؤكدة</dt>
              <dd>{{ formatNumber(data()!.alerts.confirmed) }}</dd>
            </div>
            <div>
              <dt>ملغية</dt>
              <dd>{{ formatNumber(data()!.alerts.unsubscribed) }}</dd>
            </div>
            <div>
              <dt>وظائف اتبعتت النهاردة</dt>
              <dd>{{ formatNumber(data()!.alerts.sentToday) }}</dd>
            </div>
          </dl>
        </div>
      }
    </section>
  `,
  styles: `
    .gate {
      display: grid;
      gap: var(--s3);
      max-width: 460px;
    }

    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--s3);
      flex-wrap: wrap;
      margin-bottom: var(--s4);
    }

    .stamp {
      font-size: 0.8125rem;
      color: var(--muted);
    }

    .actions {
      display: flex;
      align-items: center;
      gap: var(--s3);
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: var(--s3);
      margin-bottom: var(--s5);
    }

    .card {
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--surface);
      padding: var(--s4);
      display: grid;
      gap: 6px;
    }

    .card span {
      font-size: 0.75rem;
      color: var(--muted);
    }

    .card strong {
      font-size: 1.35rem;
      font-variant-numeric: tabular-nums;
    }

    .panel + .panel {
      margin-top: var(--s4);
    }

    h2 {
      font-size: 0.9375rem;
      margin: 0 0 var(--s3);
      font-family: var(--font-display);
    }

    .table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.8125rem;
    }

    .table th {
      text-align: start;
      font-weight: 500;
      color: var(--muted);
      padding: 6px 8px;
      border-bottom: 1px solid var(--line);
      white-space: nowrap;
    }

    .table td {
      padding: 8px;
      border-bottom: 1px solid var(--line);
      vertical-align: top;
    }

    .table tr:last-child td {
      border-bottom: 0;
    }

    .key {
      display: block;
      font-size: 0.6875rem;
      color: var(--faint);
    }

    .pill {
      display: inline-block;
      border-radius: var(--radius-pill);
      padding: 2px 9px;
      font-size: 0.6875rem;
      background: var(--surface-2);
      color: var(--muted);
      border: 1px solid var(--line);
    }

    .pill.ok {
      background: var(--brand-soft);
      border-color: #cfe6c6;
      color: var(--brand-ink);
    }

    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: var(--s3);
      margin: 0 0 var(--s4);
    }

    .facts dt {
      font-size: 0.75rem;
      color: var(--muted);
      margin-bottom: 2px;
    }

    .facts dd {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 500;
    }

    .note {
      margin: 0;
      font-size: 0.75rem;
      color: var(--faint);
      line-height: 1.8;
    }

    .err {
      margin: 0;
      color: var(--danger);
      font-size: 0.8125rem;
    }

    .muted {
      color: var(--muted);
      font-size: 0.8125rem;
      margin: 0;
    }
  `,
})
export class AdminPage {
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  protected readonly formatNumber = formatNumber;
  protected readonly token = signal('');
  protected readonly stats = signal<AdminStats | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly data = computed(() => this.stats());
  protected readonly updatedAt = computed(() => {
    const value = this.stats()?.generatedAt;
    return value ? new Date(value).toLocaleString('en-GB', { hour12: false }) : '—';
  });

  constructor() {
    effect(() => {
      this.seo.setPage({
        title: 'لوحة التحكم',
        description: 'لوحة تحكم خاصة.',
        path: '/admin',
        noindex: true,
      });
    });
  }

  protected connect(event: Event): void {
    event.preventDefault();
    this.load();
  }

  protected refresh(): void {
    this.load();
  }

  protected signOut(): void {
    this.token.set('');
    this.stats.set(null);
    this.error.set('');
  }

  protected duration(ms: number | null): string {
    if (ms === null || ms === undefined) return '—';
    if (ms < 1000) return `${ms}ms`;
    const seconds = ms / 1000;
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${Math.round(seconds % 60)}s`;
  }

  private load(): void {
    const token = this.token().trim();
    if (!token) {
      this.error.set('اكتب التوكن الأول.');
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.api.getAdminStats(token).subscribe({
      next: (stats) => {
        this.stats.set(stats);
        this.loading.set(false);
      },
      error: (error: { status?: number }) => {
        this.loading.set(false);
        this.stats.set(null);
        this.error.set(
          error?.status === 401
            ? 'التوكن غلط.'
            : error?.status === 429
              ? 'محاولات كتير — استنى شوية.'
              : 'تعذّر تحميل البيانات. اتأكد إن الـ API شغال.',
        );
      },
    });
  }
}
