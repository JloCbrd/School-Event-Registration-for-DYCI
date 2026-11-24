import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { IconComponent } from '@shared/components/icon/icon.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';

/**
 * The small experiment we built before adding FormArray to the real Register page.
 * Kept in the app so we can show, step by step, how a FormArray grows and shrinks.
 *
 * Step 1: a FormArray of plain FormControls (one name each).
 * Step 2: a FormArray of FormGroups (name + email), which is what Register uses.
 */
@Component({
  selector: 'app-lab',
  imports: [JsonPipe, ReactiveFormsModule, IconComponent, PageHeaderComponent],
  templateUrl: './lab.component.html',
  styleUrl: './lab.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LabComponent {
  // ---------- Step 1: FormArray of FormControls ----------
  protected readonly names = new FormArray([this.newName()]);

  protected addName(): void {
    this.names.push(this.newName());
  }

  protected removeName(index: number): void {
    this.names.removeAt(index);
  }

  private newName(): FormControl<string> {
    return new FormControl('', { nonNullable: true, validators: [Validators.required] });
  }

  // ---------- Step 2: FormArray of FormGroups ----------
  protected readonly form = new FormGroup({
    people: new FormArray([this.newPerson()]),
  });

  protected get people(): FormArray<FormGroup<{ name: FormControl<string>; email: FormControl<string> }>> {
    return this.form.controls.people;
  }

  protected addPerson(): void {
    this.people.push(this.newPerson());
  }

  protected removePerson(index: number): void {
    this.people.removeAt(index);
  }

  private newPerson() {
    return new FormGroup({
      name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.email],
      }),
    });
  }
}
