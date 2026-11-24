import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Placeholder blocks shown while data loads. */
@Component({
  selector: 'app-loading-skeleton',
  templateUrl: './loading-skeleton.component.html',
  styleUrl: './loading-skeleton.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoadingSkeletonComponent {
  readonly count = input(3);
  readonly shape = input<'card' | 'row'>('card');

  protected readonly items = computed(() => Array.from({ length: this.count() }));
}
