import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FieldType, FieldTypeConfig, FormlyFieldProps } from '@ngx-formly/core';

interface TimeProps extends FormlyFieldProps {
  type?: 'time' | 'datetime-local';
  presentation?: 'date-time' | 'time-date';
  locale?: string;
  hideLabel?: boolean;
  dateMin?: string;
  dateMax?: string;
}

@Component({
  standalone: true,
  selector: 'viewer-formly-time',
  template: `
    <fieldset [disabled]="formControl.disabled || props.readonly">
      @if (props.label && !props.hideLabel) { <legend>{{ props.label }}</legend> }
      @if (props.description) { <p>{{ props.description }}</p> }
      @for (part of parts; track part) {
        <label>
          {{ label(part) }}
          <input [type]="part" [value]="part === 'date' ? date : time"
            [attr.min]="part === 'date' ? props.dateMin : null"
            [attr.max]="part === 'date' ? props.dateMax : null"
            [attr.step]="part === 'time' ? 'any' : null"
            [attr.aria-required]="props.required || null" (input)="update(part, $event)"
            (blur)="formControl.markAsTouched()">
        </label>
      }
    </fieldset>
  `,
  styles: ['fieldset { border: 0; padding: 0; margin: 0; } label { display: inline-grid; gap: 4px; margin-inline-end: 12px; } input { min-height: 36px; }'],
})
export class ViewerFormlyTimeType extends FieldType<FieldTypeConfig<TimeProps>> implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private editing = false;
  private offset = '';
  date = '';
  time = '';

  get parts(): readonly ('date' | 'time')[] {
    if (this.props.type === 'time') return ['time'];
    return this.props.presentation === 'time-date' ? ['time', 'date'] : ['date', 'time'];
  }

  ngOnInit(): void {
    this.setParts(this.formControl.value);
    this.formControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      if (!this.editing) this.setParts(value);
    });
  }

  label(part: 'date' | 'time'): string {
    if (this.props.locale?.startsWith('es')) return part === 'date' ? 'Fecha' : 'Hora';
    return part === 'date' ? 'Date' : 'Time';
  }

  update(part: 'date' | 'time', event: Event): void {
    if (this.formControl.disabled || this.props.readonly) return;
    this[part] = (event.target as HTMLInputElement).value;
    const value = this.props.type === 'time' ? this.time
      : this.date && this.time ? `${this.date}T${this.time}${this.offset}` : '';
    this.editing = true;
    this.formControl.setValue(value || null);
    this.editing = false;
    this.formControl.markAsDirty();
  }

  private setParts(value: unknown): void {
    const text = typeof value === 'string' ? value : '';
    const [date, time = ''] = text.split('T', 2);
    this.date = this.props.type === 'time' ? '' : date;
    this.offset = time.match(/Z$|[+-]\d{2}:\d{2}$/)?.[0] ?? '';
    this.time = this.props.type === 'time' ? text : this.offset ? time.slice(0, -this.offset.length) : time;
  }
}
