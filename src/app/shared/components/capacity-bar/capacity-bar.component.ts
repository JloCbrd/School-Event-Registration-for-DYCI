import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { capacityLevel } from '@core/utils/stats';

/** Progress bar for event slots. `incoming` previews slots a form is about to use. */
@Component({
  selector: 'app-capacity-bar',
  templateUrl: './capacity-bar.component.html',
  styleUrl: './capacity-bar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CapacityBarComponent {
  readonly taken = input.required<number>();
  readonly capacity = input.required<number>();
  readonly incoming = input(0);

  protected readonly total = computed(() => this.taken() + this.incoming());
  protected readonly level = computed(() => capacityLevel(this.total(), this.capacity()));
  protected readonly slotsLeft = computed(() => Math.max(0, this.capacity() - this.total()));
  protected readonly takenPercent = computed(() =>
    Math.min(100, (this.taken() / this.capacity()) * 100),
  );
  protected readonly incomingPercent = computed(() =>
    Math.min(100 - this.takenPercent(), (this.incoming() / this.capacity()) * 100),
  );
}
