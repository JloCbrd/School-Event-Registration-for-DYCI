import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import jsQR from 'jsqr';

import { IconComponent } from '../icon/icon.component';

type ScannerState = 'starting' | 'scanning' | 'error';

/** The same code is ignored for this long, so one ticket held in front of the camera counts once. */
const REPEAT_DELAY_MS = 3000;
/** Frames are shrunk to this width before reading, which keeps scanning fast on older laptops. */
const MAX_FRAME_SIZE = 640;

/**
 * Camera QR scanner. Opens the camera, reads every video frame with jsQR,
 * and emits `scanned` with the text inside the QR code (our pass code).
 * Works in every modern browser because jsQR is plain JavaScript.
 * The camera is turned off automatically when this component is removed.
 */
@Component({
  selector: 'app-qr-scanner',
  imports: [IconComponent],
  templateUrl: './qr-scanner.component.html',
  styleUrl: './qr-scanner.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QrScannerComponent {
  readonly scanned = output<string>();
  readonly closed = output<void>();

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly canvas = inject(DOCUMENT).createElement('canvas');

  protected readonly state = signal<ScannerState>('starting');
  protected readonly errorMessage = signal('');
  protected readonly lastCode = signal('');

  private stream: MediaStream | null = null;
  private frameId = 0;
  private stopped = false;
  private lastCodeAt = 0;

  constructor() {
    afterNextRender(() => this.start());
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected async start(): Promise<void> {
    this.stopped = false;
    this.state.set('starting');

    if (!navigator.mediaDevices?.getUserMedia) {
      this.fail('This browser cannot open the camera here. Use localhost or an HTTPS address.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }, // back camera on phones
        audio: false,
      });
      if (this.stopped) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;

      const video = this.video().nativeElement;
      video.srcObject = stream;
      await video.play();
      this.state.set('scanning');
      this.frameId = requestAnimationFrame(this.readFrame);
    } catch (error) {
      this.fail(this.describeCameraError(error));
    }
  }

  /** Runs once per animation frame while the camera is on. */
  private readonly readFrame = (): void => {
    if (this.stopped) {
      return;
    }
    const video = this.video().nativeElement;

    if (video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      const scale = Math.min(1, MAX_FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      this.canvas.width = width;
      this.canvas.height = height;

      const context = this.canvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        context.drawImage(video, 0, 0, width, height);
        const image = context.getImageData(0, 0, width, height);
        const result = jsQR(image.data, width, height, { inversionAttempts: 'dontInvert' });
        if (result?.data) {
          this.handleCode(result.data.trim());
        }
      }
    }
    this.frameId = requestAnimationFrame(this.readFrame);
  };

  private handleCode(code: string): void {
    const now = Date.now();
    if (!code || (code === this.lastCode() && now - this.lastCodeAt < REPEAT_DELAY_MS)) {
      return;
    }
    this.lastCode.set(code);
    this.lastCodeAt = now;
    navigator.vibrate?.(80); // small buzz on phones that support it
    this.scanned.emit(code);
  }

  protected close(): void {
    this.stop();
    this.closed.emit();
  }

  /** Turns the camera off (the webcam light goes out). */
  private stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.frameId);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  private fail(message: string): void {
    this.stop();
    this.errorMessage.set(message);
    this.state.set('error');
  }

  private describeCameraError(error: unknown): string {
    const name = error instanceof DOMException ? error.name : '';
    switch (name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return 'Camera permission was blocked. Allow camera access in the browser, then try again.';
      case 'NotFoundError':
      case 'OverconstrainedError':
        return 'No camera was found on this device. Type the pass code instead.';
      case 'NotReadableError':
        return 'The camera is being used by another app. Close it, then try again.';
      default:
        return 'The camera could not start. Type the pass code instead.';
    }
  }
}
