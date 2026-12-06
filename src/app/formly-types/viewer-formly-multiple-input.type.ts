import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { resolveNumericSlider } from 'formly-form-parser';
import type { SurveyStructureRendering } from 'survey-structure';
import { ChangeDetectionStrategy, Component, ChangeDetectorRef, DestroyRef, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FieldTypeConfig } from '@ngx-formly/core';
import { FieldType, FormlyFieldProps } from '@ngx-formly/material/form-field';
import { MATERIAL_WRAPPED_FIELD_DEFAULT_OPTIONS } from './material-wrapper-default-options';

interface MultipleInputRow {
  code: string;
  label: string;
}

interface MultipleInputProps extends FormlyFieldProps {
  label?: string;
  description?: string;
  inlineDescription?: string;
  subquestions?: MultipleInputRow[];
  numericSlider?: SurveyStructureRendering['numericSlider'];
  locale?: string;
  integer?: boolean;
}

@Component({
  selector: 'ffu-viewer-multiple-input',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="ffu-multiple-input">
      <label class="ffu-label" *ngIf="props?.label">{{ props.label }}</label>
      <p class="ffu-description" *ngIf="descriptionText">{{ descriptionText }}</p>

      <div class="ffu-row" *ngFor="let row of subquestions; trackBy: trackByRow">
        <label>{{ row.label }}</label>
        <ng-container *ngIf="slider as slider; else textInput">
          <input type="range" [attr.aria-label]="row.label" [disabled]="formControl.disabled || props.readonly"
            [min]="slider.min" [max]="slider.max" [step]="slider.step"
            [value]="getRowValue(row.code) || (slider.start ?? slider.min)"
            (input)="updateRowValue(row.code, toText($any($event.target).value))"
            (pointerup)="getRowValue(row.code) || (updateRowValue(row.code, toText($any($event.target).value)))" />
          <output>{{ getRowValue(row.code) || '—' }}</output>
          <button *ngIf="getRowValue(row.code)" type="button" [disabled]="formControl.disabled || props.readonly"
            (click)="updateRowValue(row.code, '')" [attr.aria-label]="clearSliderLabel + ': ' + row.label">{{ clearSliderLabel }}</button>
        </ng-container>
        <ng-template #textInput>
        <input
          type="text"
          [disabled]="formControl.disabled"
          [value]="getRowValue(row.code)"
          (input)="updateRowValue(row.code, toText($any($event.target).value))"
        />
        </ng-template>
      </div>
    </section>
  `,
  styles: [
    `
      .ffu-label {
        display: block;
        margin-bottom: 6px;
        font-weight: 500;
      }

      .ffu-description {
        margin: 0 0 8px;
        color: #5e6573;
      }

      .ffu-row {
        display: grid;
        gap: 6px;
        margin-bottom: 10px;
      }

      .ffu-row input {
        width: 100%;
        box-sizing: border-box;
        min-width: 0;
        padding: 6px 8px;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ViewerFormlyMultipleInputType extends FieldType<FieldTypeConfig<MultipleInputProps>> implements OnInit {
  override defaultOptions = MATERIAL_WRAPPED_FIELD_DEFAULT_OPTIONS;

  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  get slider() {
    return resolveNumericSlider(this.props.numericSlider, this.field, this.props.integer);
  }

  ngOnInit(): void {
    if (this.props.numericSlider?.references) {
      this.formControl.root.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.changeDetector.markForCheck());
    }
    const current = this.getCurrentObjectValue();
    const key = Array.isArray(this.field.key) ? this.field.key[0] : this.field.key;
    if (key !== undefined && this.model && (!Array.isArray(this.field.key) || this.field.key.length === 1)) {
      for (const row of this.subquestions) {
        const flatKey = `${key}_${row.code}`;
        if (!Object.prototype.hasOwnProperty.call(current, row.code)
          && Object.prototype.hasOwnProperty.call(this.model, flatKey)) {
          current[row.code] = this.model[flatKey];
        }
        // Keep one editable answer. A stale flat alias must not restore erased text.
        delete this.model[flatKey];
      }
    }
    this.formControl.setValue(current);
  }

  get subquestions(): MultipleInputRow[] {
    return Array.isArray(this.props.subquestions) ? this.props.subquestions : [];
  }

  get descriptionText(): string {
    return this.toText(this.props?.inlineDescription ?? this.props?.description);
  }

  get clearSliderLabel(): string {
    return this.props.locale?.startsWith('es') ? 'Borrar valor' : 'Clear value';
  }

  trackByRow(index: number, row: MultipleInputRow): string {
    return row?.code ?? String(index);
  }

  getRowValue(code: string): string {
    return this.toText(this.formControl.value?.[code]);
  }

  updateRowValue(code: string, value: string): void {
    const current = this.getCurrentObjectValue();
    current[code] = value;
    this.formControl.setValue(current);
    this.formControl.markAsDirty();
    this.formControl.markAsTouched();
  }

  toText(value: unknown): string {
    return String(value ?? '');
  }

  private getCurrentObjectValue(): Record<string, unknown> {
    const value = this.formControl.value;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return { ...value } as Record<string, unknown>;
    }
    return {};
  }
}
