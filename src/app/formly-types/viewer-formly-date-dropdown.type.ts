import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FieldType, FieldTypeConfig, FormlyFieldProps } from '@ngx-formly/core';
import { DateDropdown, DateDropdownOptions } from 'formly-form-parser';

@Component({
  standalone: true,
  selector: 'viewer-formly-date-dropdown',
  imports: [CommonModule],
  template: `
    <fieldset [disabled]="formControl.disabled || props.readonly">
      <legend *ngIf="props.label">{{ props.label }}</legend>
      <span *ngFor="let part of calendar.parts">
        <label>
          {{ calendar.label(part) }}
          <select [value]="calendar.selection(part, formControl.value)"
            [attr.aria-required]="props.required || null" (change)="select(part, $event)" (blur)="formControl.markAsTouched()">
            <option value="" [selected]="!calendar.selection(part, formControl.value)">—</option>
            <option *ngFor="let item of calendar.choices(part); trackBy: choiceValue" [value]="item.value"
              [selected]="calendar.selection(part, formControl.value) === item.value.toString()">{{ item.label }}</option>
          </select>
        </label>
      </span>
    </fieldset>
  `,
  styles: ['fieldset { border: 0; padding: 0; margin: 0; } label { display: inline-grid; gap: 4px; margin-inline-end: 12px; } select { min-height: 36px; }'],
})
export class ViewerFormlyDateDropdownType extends FieldType<FieldTypeConfig<FormlyFieldProps & DateDropdownOptions>> implements OnInit {
  calendar!: DateDropdown;

  ngOnInit(): void {
    this.calendar = new DateDropdown(this.props);
  }

  choiceValue(_index: number, item: { value: number }): number {
    return item.value;
  }

  select(part: DateDropdown['parts'][number], event: Event): void {
    if (this.formControl.disabled || this.props.readonly) return;
    this.formControl.setValue(this.calendar.update(part, (event.target as HTMLSelectElement).value));
    this.formControl.markAsDirty();
    this.formControl.markAsTouched();
  }
}
