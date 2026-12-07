import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import type { FormlyFieldConfig, FormlyFormOptions } from '@ngx-formly/core';
import { generatePublicationFields, transformSurveyToFormly } from 'formly-form-parser';
import type { SurveyStructureField, SurveyStructureMatrix } from 'survey-structure';
import { parseSurveyStructure } from 'survey-structure';
import { appConfig } from '../app.config';
import { FormlyFormViewerComponent } from './formly-form-viewer.component';

/** Exercise the JSON publication boundary, not handwritten copies of parser output. */
describe('Material viewer with published parser output', () => {
  let fixture: ComponentFixture<FormlyFormViewerComponent>;
  let viewer: FormlyFormViewerComponent;

  const timerPublication = (action: 'advance' | 'warn-and-advance' | 'lock-answer', required = false, disablePrevious = true) => {
    const survey = parseSurveyStructure({
      surveyStructureVersion: '2.1.0', id: 'timer-test', settings: { layout: 'question' },
      fields: [
        { id: 'before', code: 'BEFORE', type: 'display', label: 'Before the timed question' },
        { id: 'timer', code: 'TIMED', type: 'short-text', label: 'Timed question', required,
          timer: { seconds: 3, action, expiryMessage: 'The time is up', expiryMessageSeconds: 2,
            disableNext: true, disablePrevious,
            warnings: [{ secondsBeforeExpiry: 1, message: 'Almost over ({TIME})' }] },
          ...(required ? { responseValidation: { responseFormatPattern: '^ok$' } } : {}) },
        { id: 'after', code: 'AFTER', type: 'display', label: 'After the timed question' },
      ],
    });
    return JSON.parse(JSON.stringify(generatePublicationFields(survey, { locale: 'en' }))) as FormlyFieldConfig[];
  };

  const publication = (fields: SurveyStructureField[]): FormlyFieldConfig[] => JSON.parse(JSON.stringify(
    transformSurveyToFormly({ surveyStructureVersion: '2.1.0', id: 'test', fields }, { typeMap: { custom: 'repeat' } }).formlyFields,
  ));

  const matrixField = (mode: SurveyStructureMatrix['mode'], attributes: Record<string, unknown> = {}): SurveyStructureField => parseSurveyStructure({
    surveyStructureVersion: '2.1.0', id: 'test', fields: [{
    id: 'matrix', code: 'MATRIX', type: 'matrix', label: 'Question 1',
    matrix: mode === 'dual-single'
      ? { mode, rows: [{ code: 'R1', label: 'Row 1' }], columns: [
        { code: 'S0', label: 'Scale 1', options: [{ code: 'A1', label: 'Option 1' }, { code: 'A2', label: 'Option 2' }] },
        { code: 'S1', label: 'Scale 2', options: [{ code: 'B1', label: 'Option 3' }, { code: 'B2', label: 'Option 4' }] },
      ] }
      : { mode, rows: [{ code: 'R1', label: 'Row 1' }], columns: [
        { code: 'C1', label: 'Column 1' }, { code: 'C2', label: 'Column 2' },
      ] },
    ...attributes,
    }],
  }).fields[0];

  const render = (fields: SurveyStructureField[], model: Record<string, unknown> = {}, options: FormlyFormOptions = {}) => {
    fixture = TestBed.createComponent(FormlyFormViewerComponent);
    viewer = fixture.componentInstance;
    fixture.componentRef.setInput('fields', publication(fields));
    fixture.componentRef.setInput('model', model);
    fixture.componentRef.setInput('options', options);
    fixture.detectChanges();
  };

  const element = (selector: string, index = 0): HTMLElement => {
    const result = fixture.nativeElement.querySelectorAll(selector)[index] as HTMLElement;
    expect(result).withContext(selector).toBeTruthy();
    return result;
  };

  const click = (selector: string, index = 0) => {
    element(selector, index).click();
    fixture.detectChanges();
  };

  const inputValue = (selector: string, value: string, index = 0) => {
    const input = fixture.nativeElement.querySelectorAll(selector)[index] as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormlyFormViewerComponent, NoopAnimationsModule],
      providers: appConfig.providers,
    }).compileComponents();
  });

  it('hydrates flat multiple inputs once and does not restore an erased alias', () => {
    render([{ id: 'multi', code: 'MULTI', type: 'multiple-input', label: 'Question',
      subquestions: [{ code: 'R1', label: 'Input 1' }, { code: 'R2', label: 'Input 2' }],
    }], { MULTI_R1: 'Prefilled answer', MULTI_R2: 'Second answer' });
    const inputs = fixture.nativeElement.querySelectorAll('ffu-viewer-multiple-input input');
    expect(inputs[0].value).toBe('Prefilled answer');
    expect(inputs[1].value).toBe('Second answer');
    expect(viewer.model['MULTI_R1']).toBeUndefined();
    inputValue('ffu-viewer-multiple-input input', '');
    expect(viewer.model['MULTI']).toEqual({ R1: '', R2: 'Second answer' });
    expect(viewer.form.get('MULTI')?.dirty).toBeTrue();
  });

  it('keeps an explicit nested empty input instead of restoring its old flat value', () => {
    render([{ id: 'multi', code: 'MULTI', type: 'multiple-input', label: 'Question',
      subquestions: [{ code: 'R1', label: 'Input 1' }],
    }], { MULTI: { R1: '' }, MULTI_R1: 'Old answer' });
    expect(fixture.nativeElement.querySelector('ffu-viewer-multiple-input input').value).toBe('');
    expect(viewer.model['MULTI_R1']).toBeUndefined();
  });

  it('keeps a filtered numeric row disabled until its source condition becomes true', () => {
    const grid = {
      ...matrixField('number'),
      required: true,
      matrix: {
        mode: 'number',
        filteredRows: 'disabled',
        numericChoices: [-0.3, 0.1, 0.5, 0.9],
        rows: [{ code: 'R1', label: 'Row 1', visibility: { condition: {
          type: 'comparison', responseReference: { fieldCode: 'GATE' }, operator: 'equals', value: 'show',
        } } }],
        columns: [{ code: 'C1', label: 'Column 1' }],
      },
    } as SurveyStructureField;
    render([{ id: 'gate', code: 'GATE', type: 'short-text', label: 'Gate' }, grid]);
    const dropdown = (): HTMLSelectElement => fixture.nativeElement.querySelector('ffu-viewer-matrix select');
    expect(dropdown().disabled).toBeTrue();
    expect(Array.from(dropdown().options, option => option.value)).toEqual(['', '-0.3', '0.1', '0.5', '0.9']);
    viewer.form.get('GATE')?.setValue('show');
    fixture.detectChanges();
    expect(dropdown().disabled).toBeFalse();
    dropdown().value = '0.1';
    dropdown().dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: 0.1 } });
    viewer.form.get('MATRIX')?.setValue({ R1: { C1: 0.2 } });
    expect(viewer.form.get('MATRIX')?.hasError('matrixCells')).toBeTrue();
    viewer.form.get('GATE')?.setValue('hide');
    fixture.detectChanges();
    expect(dropdown().disabled).toBeTrue();
  });

  it('renders a single matrix and stores the selected column code', () => {
    render([matrixField('single')]);
    expect(fixture.nativeElement.querySelectorAll('mat-radio-button').length).toBe(2);
    expect(fixture.nativeElement.querySelector('mat-checkbox')).toBeNull();
    click('input[type="radio"]', 1);
    expect(viewer.model['MATRIX']).toEqual({ R1: 'C2' });
    expect(viewer.model['MATRIX_R1']).toBeUndefined();
  });

  it('reads negative encoded cells as unchecked and writes the declared values', () => {
    const field = { ...matrixField('multiple'), responseEncoding: { selectedValue: 'Y', unselectedValue: 'N' } };
    render([field], { MATRIX: { R1: { C1: 'N' } } });
    expect(fixture.nativeElement.querySelector('mat-radio-button')).toBeNull();
    expect((fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement).checked).toBeFalse();
    click('input[type="checkbox"]');
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: 'Y' } });
    expect(viewer.model['MATRIX_R1_C1']).toBeUndefined();
    click('input[type="checkbox"]');
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: 'N' } });
    expect(viewer.model['MATRIX_R1_C1']).toBeUndefined();
  });

  it('uses booleans when no selection encoding is declared, without filling other cells', () => {
    render([matrixField('multiple')]);
    expect(viewer.model['MATRIX']).toBeUndefined();
    click('input[type="checkbox"]');
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: true } });
    click('input[type="checkbox"]');
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: false } });
    expect(viewer.model['MATRIX_R1_C2']).toBeUndefined();
  });

  it('hydrates neutral matrix defaults as encoded answers from the generated publication', () => {
    render([matrixField('multiple', {
      defaultValue: { R1: { C1: true, C2: false } },
      responseEncoding: { selectedValue: 'Y', unselectedValue: 'N' },
    })]);
    const inputs = fixture.nativeElement.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
    expect(inputs[0].checked).toBeTrue();
    expect(inputs[1].checked).toBeFalse();
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: 'Y', C2: 'N' } });
  });

  it('hydrates explicit scalar defaults, including zero', () => {
    render([
      { id: 'text', code: 'TEXT', type: 'short-text', label: 'Text', defaultValue: 'Initial answer' },
      { id: 'number', code: 'NUMBER', type: 'number', label: 'Number', defaultValue: 0 },
    ]);
    expect(viewer.model['TEXT']).toBe('Initial answer');
    expect(viewer.model['NUMBER']).toBe(0);
  });

  it('hydrates flat matrix answers without treating N as selected', () => {
    render([{ ...matrixField('multiple'), responseEncoding: { selectedValue: 'Y', unselectedValue: 'N' } }],
      { MATRIX_R1_C1: 'N', MATRIX_R1_C2: 'Y' });
    const inputs = fixture.nativeElement.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
    expect(inputs[0].checked).toBeFalse();
    expect(inputs[1].checked).toBeTrue();
    click('input[type="checkbox"]', 1);
    expect(viewer.model['MATRIX_R1_C2']).toBeUndefined();
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: 'N', C2: 'N' } });
  });

  it('renders text cells and retains the row/column answer shape', () => {
    render([matrixField('text')]);
    expect(fixture.nativeElement.querySelectorAll('input[type="text"]').length).toBe(2);
    inputValue('input[type="text"]', 'Answer text');
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: 'Answer text' } });
  });

  it('renders numeric cells and restores range/integer validators lost in JSON', () => {
    render([{ ...matrixField('number'), responseValidation: { min: 0, max: 3, integer: true } }]);
    expect(fixture.nativeElement.querySelectorAll('input[type="number"]').length).toBe(2);
    inputValue('input[type="number"]', '0');
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: 0 } });
    expect(viewer.form.valid).toBeTrue();
    for (const invalidValue of ['-1', '4', '1.5']) {
      inputValue('input[type="number"]', invalidValue);
      expect(viewer.form.get('MATRIX')?.hasError('matrixCells')).withContext(invalidValue).toBeTrue();
    }
    inputValue('input[type="number"]', '');
    expect(viewer.model['MATRIX']).toEqual({ R1: { C1: null } });
    expect(viewer.form.valid).toBeTrue();
  });

  it('keeps both scales independent and validates their own option codes', () => {
    render([{ ...matrixField('dual-single'), required: true }]);
    expect(fixture.nativeElement.querySelectorAll('th[scope="colgroup"]').length).toBe(2);
    expect(viewer.form.get('MATRIX')?.hasError('matrixCells')).toBeTrue();
    click('input[type="radio"]', 1);
    expect(viewer.model['MATRIX']).toEqual({ R1: { S0: 'A2' } });
    expect(viewer.form.valid).toBeFalse();
    click('input[type="radio"]', 2);
    expect(viewer.model['MATRIX']).toEqual({ R1: { S0: 'A2', S1: 'B1' } });
    expect(viewer.model['MATRIX_R1_S0']).toBeUndefined();
    expect(viewer.model['MATRIX_R1_S1']).toBeUndefined();
    expect(viewer.form.valid).toBeTrue();
    viewer.form.get('MATRIX')?.setValue({ R1: { S0: 'B1', S1: 'B1' } });
    expect(viewer.form.get('MATRIX')?.hasError('matrixCells')).toBeTrue();
  });

  it('offers an explicit empty answer for each optional scale', () => {
    render([matrixField('dual-single')]);
    expect(fixture.nativeElement.querySelectorAll('input[type="radio"]').length).toBe(6);
    click('input[type="radio"]');
    click('input[type="radio"]', 2);
    expect(viewer.model['MATRIX']).toEqual({ R1: { S0: '' } });
    expect(viewer.form.valid).toBeTrue();
  });

  for (const mode of ['single', 'multiple', 'text'] as const) {
    it(`requires real answers for a required ${mode} matrix after JSON publication`, () => {
      render([{ ...matrixField(mode), required: true }]);
      viewer.form.get('MATRIX')?.setValue({ R1: {} });
      expect(viewer.form.get('MATRIX')?.hasError('matrixCells')).toBeTrue();
    });
  }

  const ranking: SurveyStructureField = {
    id: 'rank', code: 'RANK', type: 'ranking', label: 'Ranking', required: true,
    rendering: { rankingAvailableLabel: 'Opciones del catálogo', rankingSelectedLabel: 'Orden elegido' },
    options: [{ code: 'A1', label: 'Option 1' }, { code: 'A2', label: 'Option 2' }],
    responseValidation: { minSelections: 1, maxSelections: 1 },
  };

  it('starts ranking unanswered and lets the user add/remove a subset with shared limits', () => {
    render([ranking]);
    const headings = [...fixture.nativeElement.querySelectorAll('.ffu-ranking h3')].map(heading => heading.textContent.trim());
    expect(headings).toEqual(['Opciones del catálogo', 'Orden elegido']);
    expect(viewer.model['RANK']).toBeUndefined();
    expect(viewer.form.valid).toBeFalse();
    click('.ffu-ranking-available button');
    expect(viewer.model['RANK']).toEqual(['A1']);
    expect(viewer.form.valid).toBeTrue();
    click('.ffu-ranking-available button');
    expect(viewer.model['RANK']).toEqual(['A1', 'A2']);
    expect(viewer.form.get('RANK')?.hasError('maxSelections')).toBeTrue();
    click('.ffu-ranking-actions button');
    expect(viewer.model['RANK']).toEqual(['A2']);
    expect(viewer.form.valid).toBeTrue();
  });

  it('keeps a preloaded partial ranking instead of appending all remaining options', () => {
    render([ranking], { RANK: ['A2'] });
    expect(viewer.form.get('RANK')?.value).toEqual(['A2']);
    expect(fixture.nativeElement.querySelectorAll('.ffu-ranking-item').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.ffu-ranking-available button').length).toBe(1);
  });

  it('lets the user reorder selected ranking items', () => {
    render([{ ...ranking, responseValidation: { maxSelections: 2 } }], { RANK: ['A1', 'A2'] });
    click('.ffu-ranking-item:nth-child(2) .ffu-ranking-actions button', 1);
    expect(viewer.model['RANK']).toEqual(['A2', 'A1']);
  });

  it('keeps answers, form and host options when fields are refreshed', () => {
    const field: SurveyStructureField = { id: 'name', code: 'NAME', type: 'short-text', label: 'Name' };
    const options = { formState: { hostContext: 'keep' } };
    render([field], { NAME: 'Captured answer' }, options);
    const originalForm = viewer.form;
    fixture.componentRef.setInput('fields', publication([{ ...field, label: 'Updated label' }]));
    fixture.detectChanges();
    expect(viewer.model).toEqual({ NAME: 'Captured answer' });
    expect(viewer.form.get('NAME')?.value).toBe('Captured answer');
    expect(viewer.form).toBe(originalForm);
    expect(viewer.options).toBe(options);
    expect(viewer.options.formState.hostContext).toBe('keep');
  });

  it('retains model and options supplied with an asynchronous fields update', () => {
    render([]);
    const options = { formState: { loaded: true } };
    fixture.componentRef.setInput('fields', publication([{ id: 'name', code: 'NAME', type: 'short-text', label: 'Name' }]));
    fixture.componentRef.setInput('model', { NAME: 'Loaded answer' });
    fixture.componentRef.setInput('options', options);
    fixture.detectChanges();
    expect(viewer.model).toEqual({ NAME: 'Loaded answer' });
    expect(viewer.options).toBe(options);
  });

  it('executes a generated neutral visibility condition against captured answers', () => {
    render([
      { id: 'age', code: 'AGE', type: 'number', label: 'Age' },
      { id: 'follow', code: 'FOLLOW', type: 'short-text', label: 'Follow-up', visibility: { condition: {
        type: 'comparison', responseReference: { fieldCode: 'AGE' }, operator: 'greater-than-or-equal', value: 18,
      } } },
    ]);
    expect(viewer.effectiveFields[1].hide).toBeTrue();
    inputValue('input[type="number"]', '18');
    expect(viewer.effectiveFields[1].hide).toBeFalse();
    expect(viewer.effectiveFields[1].expressions?.['hide']).toContain('AGE');
  });

  it('retains built-in range and pattern validators after publication', () => {
    render([
      { id: 'age', code: 'AGE', type: 'number', label: 'Age', responseValidation: { min: 18, max: 99 } },
      { id: 'code', code: 'CODE', type: 'short-text', label: 'Code', responseValidation: { responseFormatPattern: '^A[0-9]+$' } },
    ]);
    viewer.form.get('AGE')?.setValue(17);
    viewer.form.get('CODE')?.setValue('wrong');
    expect(viewer.form.get('AGE')?.hasError('min')).toBeTrue();
    expect(viewer.form.get('CODE')?.hasError('pattern')).toBeTrue();
    viewer.form.get('AGE')?.setValue(100);
    expect(viewer.form.get('AGE')?.hasError('max')).toBeTrue();
    viewer.form.get('AGE')?.setValue(18);
    viewer.form.get('CODE')?.setValue('A1');
    expect(viewer.form.valid).toBeTrue();
  });

  it('blocks another submit and disables capture while the host is saving', () => {
    render([{ id: 'name', code: 'NAME', type: 'short-text', label: 'Name' }]);
    const submitted = jasmine.createSpy('submitted');
    viewer.submitForm.subscribe(submitted);
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();
    viewer.onSubmit();
    expect(submitted).not.toHaveBeenCalled();
    expect((fixture.nativeElement.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBeTrue();
    expect((fixture.nativeElement.querySelector('.ffv-submit-button') as HTMLButtonElement).disabled).toBeTrue();
    fixture.componentRef.setInput('submitting', false);
    fixture.detectChanges();
    viewer.onSubmit();
    expect(submitted).toHaveBeenCalledTimes(1);
  });

  it('restores integer validation from JSON and preserves literal punctuation', () => {
    render([{ id: 'i', code: 'I.N[0]', type: 'number', label: 'Integer', responseValidation: { integer: true } }]);
    const control = viewer.form.get(['I.N[0]'])!;
    expect(control).toBeTruthy();
    const submitted = jasmine.createSpy('submitted'); viewer.submitForm.subscribe(submitted);
    control.setValue(1.5); fixture.detectChanges(); viewer.onSubmit();
    expect(control.hasError('integer')).toBeTrue();
    expect(submitted).not.toHaveBeenCalled();
    control.setValue(2); fixture.detectChanges();
    expect(viewer.model['I.N[0]']).toBe(2);
    expect(viewer.model['I']).toBeUndefined();
    expect(viewer.form.valid).toBeTrue();
  });

  it('evaluates custom child conditions against root and sibling answers', () => {
    render([{ id: 'root', code: 'ROOT', label: 'Root', type: 'short-text' }, {
      id: 'block', code: 'BLOCK', label: 'Block', type: 'custom', childrenFields: [
        { id: 'child', code: 'CHILD', label: 'Child', type: 'short-text' },
        { id: 'dep', code: 'DEP', label: 'Dependent', type: 'short-text', visibility: { condition: {
          type: 'all', conditions: [
            { type: 'answered', responseReference: { fieldCode: 'ROOT' } },
            { type: 'answered', responseReference: { fieldCode: 'CHILD' } },
          ],
        } } },
      ],
    }]);
    const dependent = viewer.effectiveFields[1].fieldGroup![1];
    expect(dependent.hide).toBeTrue();
    viewer.form.get('ROOT')?.setValue('yes');
    viewer.form.get(['BLOCK', 'CHILD'])?.setValue('ready'); fixture.detectChanges();
    expect(dependent.hide).toBeFalse();
  });

  it('hiding a matrix cannot revive the removed answer through a flat alias', () => {
    render([{ id: 'root', code: 'ROOT', label: 'Root', type: 'number' },
      { ...matrixField('number'), visibility: { condition: { type: 'comparison',
        responseReference: { fieldCode: 'ROOT' }, operator: 'equals', value: 1 } } },
    ], { ROOT: 1, MATRIX_R1_C1: 7 });
    expect(viewer.form.get('MATRIX')?.value).toEqual({ R1: { C1: 7 } });
    expect(viewer.model['MATRIX_R1_C1']).toBeUndefined();
    viewer.form.get('ROOT')?.setValue(0); fixture.detectChanges();
    expect(viewer.model['MATRIX']).toBeUndefined();
    expect(viewer.model['MATRIX_R1_C1']).toBeUndefined();
    viewer.form.get('ROOT')?.setValue(1); fixture.detectChanges();
    expect(viewer.form.get('MATRIX')?.value == null).toBeTrue();
  });

  const mountTimer = (action: 'advance' | 'warn-and-advance' | 'lock-answer', required = false, disablePrevious = true) => {
    render([]);
    fixture.componentRef.setInput('fields', timerPublication(action, required, disablePrevious));
    fixture.detectChanges();
    click('.ffu-stepper-actions button', 1);
  };

  it('blocks navigation during the countdown, shows notices and advances after the expiry message', fakeAsync(() => {
    mountTimer('warn-and-advance');
    expect(element('[role="timer"]').textContent).toContain('0:03');
    expect(element('.ffu-stepper-actions button', 0).hasAttribute('disabled')).toBeTrue();
    expect(element('.ffu-stepper-actions button', 1).hasAttribute('disabled')).toBeTrue();
    tick(2_000); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Almost over (0:01)');
    tick(1_000); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('The time is up');
    tick(1_999); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('formly-material-question-timer')).toBeTruthy();
    tick(1); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('formly-material-question-timer')).toBeNull();
    expect(fixture.nativeElement.querySelector('.survey-display-text')?.textContent).toContain('After the timed question');
    fixture.destroy();
  }));

  it('keeps the normal required and format validators when auto-advance is requested', fakeAsync(() => {
    mountTimer('advance', true);
    const control = viewer.form.get('TIMED')!;
    expect(control.hasError('required')).toBeTrue();
    control.setValue('wrong');
    expect(control.hasError('responseFormatPattern') || control.hasError('pattern')).toBeTrue();
    tick(3_000); fixture.detectChanges();
    expect(control.touched).toBeTrue();
    expect(fixture.nativeElement.querySelector('formly-material-question-timer')).toBeTruthy();
    control.setValue('ok'); fixture.detectChanges();
    click('.ffu-stepper-actions button', 1);
    expect(fixture.nativeElement.querySelector('formly-material-question-timer')).toBeNull();
    fixture.destroy();
  }));

  it('locks interaction at the deadline while preserving the answer and its validation', fakeAsync(() => {
    mountTimer('lock-answer', true);
    const control = viewer.form.get('TIMED')!;
    control.setValue('ok');
    tick(3_000); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('formly-material-question-timer [inert]')).toBeTruthy();
    expect(control.enabled).toBeTrue();
    expect(control.value).toBe('ok');
    expect(element('.ffu-stepper-actions button', 1).hasAttribute('disabled')).toBeFalse();
    fixture.destroy();
  }));

  it('disposes an unexpired timer when the respondent returns to the previous question', fakeAsync(() => {
    mountTimer('advance', false, false);
    click('.ffu-stepper-actions button');
    expect(fixture.nativeElement.querySelector('formly-material-question-timer')).toBeNull();
    tick(4_000); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.survey-display-text')?.textContent).toContain('Before the timed question');
    fixture.destroy();
  }));

  it('captures a recurring leap day and writes a numeric slider value after interaction', () => {
    render([
      { id: 'date', code: 'DATE', type: 'date', label: 'Date', dateValueType: 'month-day',
        rendering: { dateDropdowns: true, dateFormat: 'mdy' } },
      { id: 'slider', code: 'SLIDE', type: 'multiple-input', label: 'Slider',
        subquestions: [{ code: 'R', label: 'Value' }], responseValidation: { numericText: true },
        rendering: { numericSlider: { min: 0, max: 20, step: 2 } } },
    ]);
    const select = (index: number, value: string) => {
      const input = fixture.nativeElement.querySelectorAll('viewer-formly-date-dropdown select')[index] as HTMLSelectElement;
      input.value = value;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
    };
    select(0, '2');
    select(1, '29');
    expect(viewer.model['DATE']).toBe('02-29');
    expect(viewer.model['SLIDE']?.R ?? '').toBe('');
    const range = fixture.nativeElement.querySelector('input[type="range"]') as HTMLInputElement;
    range.value = '12';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(viewer.model['SLIDE'].R).toBe('12');
  });

  it('keeps time-only and both date/time orders as canonical strings', () => {
    render([
      { id: 'clock', code: 'CLOCK', type: 'date', label: 'Clock', dateValueType: 'time' },
      { id: 'stamp', code: 'STAMP', type: 'date', label: 'Timestamp', dateValueType: 'date-time',
        rendering: { dateOrder: 'time-date' } },
      { id: 'other', code: 'OTHER', type: 'date', label: 'Other', dateValueType: 'date-time' },
    ]);
    const inputs = [...fixture.nativeElement.querySelectorAll('viewer-formly-time input')] as HTMLInputElement[];
    expect(inputs.map(input => input.type)).toEqual(['time', 'time', 'date', 'date', 'time']);
    for (const [index, value] of ['13:40:27', '08:15', '2026-04-11', '2026-04-12', '16:45'].entries()) {
      inputs[index].value = value;
      inputs[index].dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    }
    expect(viewer.model['CLOCK']).toBe('13:40:27');
    expect(viewer.model['STAMP']).toBe('2026-04-11T08:15');
    expect(viewer.model['OTHER']).toBe('2026-04-12T16:45');
  });

  it('updates a slider bound from an earlier answer without overwriting its saved value', () => {
    render([
      { id: 'limit', code: 'LIMIT', type: 'number', label: 'Limit' },
      { id: 'slider', code: 'SLIDE', type: 'multiple-input', label: 'Slider',
        subquestions: [{ code: 'R', label: 'Value' }], responseValidation: { numericText: true },
        rendering: { numericSlider: { min: 0, max: 100, step: 2, references: { max: [{ fieldCode: 'LIMIT' }, 2, { operator: '*' }] } } } },
    ]);
    const range = () => fixture.nativeElement.querySelector('input[type="range"]') as HTMLInputElement;
    viewer.form.get('LIMIT')!.setValue(10);
    fixture.detectChanges();
    expect(range().max).toBe('20');
    range().value = '12';
    range().dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    viewer.form.get('LIMIT')!.setValue(5);
    fixture.detectChanges();
    expect(range().max).toBe('10');
    expect(viewer.model['SLIDE']).toEqual({ R: '12' });
  });

  it('renders LimeSurvey button-choice questions instead of leaving their controls blank', () => {
    render([
      { id: 'yes', code: 'Y', type: 'yes-no', label: 'Yes or no',
        options: [{ code: 'Y', label: 'Sí' }, { code: 'N', label: 'No' }], rendering: { widget: 'button-group' } },
      { id: 'gender', code: 'G', type: 'gender', label: 'Gender',
        options: [{ code: 'F', label: 'Femenino' }, { code: 'M', label: 'Masculino' }],
        rendering: { widget: 'button-group' } },
    ]);
    const radios = [...fixture.nativeElement.querySelectorAll('ffu-viewer-n-option-radio mat-radio-button')];
    expect(radios.map(radio => radio.textContent?.trim())).toEqual(['Sí', 'No', 'Femenino', 'Masculino']);
  });

  it('uses native comment response keys and omits Other when a question has no Other option', () => {
    render([
      { id: 'list', code: 'LIST', type: 'list-with-comment', label: 'List',
        options: [{ code: 'A', label: 'A' }], commentResponseKey: 'LIST_comment' },
      { id: 'multiple', code: 'MULTI', type: 'multiple-choice-with-comments', label: 'Multiple',
        options: [{ code: 'SQ01', label: 'SQ01', commentResponseKey: 'MULTI_SQ01comment' }] },
    ]);
    const list = fixture.nativeElement.querySelector('ffu-viewer-select-inline input[type=radio]');
    const multi = fixture.nativeElement.querySelector('ffu-viewer-checkbox-with-text input[type=checkbox]');
    list.click();
    multi.click();
    fixture.detectChanges();
    const comment = fixture.nativeElement.querySelector('ffu-viewer-checkbox-with-text input[type=text]');
    comment.value = 'A LimeSurvey comment';
    comment.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(viewer.model['MULTI_SQ01comment']).toBe('A LimeSurvey comment');
    expect(viewer.model['MULTI_SQ01_comment']).toBeUndefined();
    expect(viewer.model['LIST_OTHER_value']).toBeUndefined();
  });

  it('registers the default date picker for calendar dates without dropdowns', () => {
    render([{ id: 'calendar', code: 'CALENDAR', type: 'date', label: 'Calendar', dateValueType: 'date' }]);
    expect(fixture.nativeElement.querySelector('formly-field-mat-datepicker input')).not.toBeNull();
  });

});
