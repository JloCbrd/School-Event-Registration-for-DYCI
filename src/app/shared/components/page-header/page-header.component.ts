import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Page title with an optional subtitle. Buttons placed inside the tag appear on the right. */
@Component({
  selector: 'app-page-header',
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
}
