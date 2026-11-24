import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { IconComponent } from '../icon/icon.component';

/**
 * Dialog window. Put the body inside the tag and the buttons in an element with the
 * `modalFooter` attribute. Closes on Escape, backdrop click, or the close button.
 */
@Component({
  selector: 'app-modal',
  imports: [IconComponent],
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
})
export class ModalComponent {
  readonly title = input.required<string>();
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly closed = output<void>();

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  constructor() {
    const document = inject(DOCUMENT);
    const opener = document.activeElement as HTMLElement | null;

    // Stop the page behind the dialog from scrolling, and restore everything when it closes.
    document.body.classList.add('modal-open');
    inject(DestroyRef).onDestroy(() => {
      document.body.classList.remove('modal-open');
      opener?.focus?.();
    });

    afterNextRender(() => this.panel().nativeElement.focus());
  }
}
