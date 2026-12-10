import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { formatNumber } from '../../core/format';
import { HomeData } from '../../core/models';
import { SeoService } from '../../core/seo.service';
import { JobCardComponent } from '../../shared/job-card/job-card';
import { SearchBarComponent } from '../../shared/search-bar/search-bar';

@Component({
  selector: 'app-home',
  imports: [RouterLink, JobCardComponent, SearchBarComponent],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements OnInit {
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);

  readonly home = input<HomeData | null>(null);

  protected readonly formatNumber = formatNumber;
  protected readonly apiUrl = environment.apiUrl;

  ngOnInit(): void {
    this.seo.setPage({
      title: 'وظّفني — وظائف في مكان واحد',
      description:
        'ابحث في آلاف إعلانات الوظائف من مصادر متعددة في مكان واحد: تقنية، تسويق، مبيعات، هندسة، محاسبة، ووظائف عن بُعد في مصر والخليج. مرتّبة و محدّثة أوتوماتيك.',
      path: '/',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'وظّفني',
        url: environment.siteUrl,
        inLanguage: 'ar',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${environment.siteUrl}/jobs?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    });
  }

  protected search(event: { q: string; city: string }): void {
    const queryParams: Record<string, string> = {};
    if (event.q) queryParams['q'] = event.q;
    if (event.city) queryParams['city'] = event.city;

    void this.router.navigate(['/jobs'], { queryParams });
  }
}
