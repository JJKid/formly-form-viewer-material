import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DoCheck, inject, OnDestroy } from '@angular/core';
import { FieldWrapper, FormlyFieldConfig } from '@ngx-formly/core';
import {
  getFormlyQuestionTimerMessages, isFormlyTimerFieldVisible, startFormlyQuestionTimer,
  type FormlyQuestionTimerState,
} from 'formly-form-parser';
import type { SurveyQuestionTimer } from 'survey-structure';

@Component({
  selector: 'formly-material-question-timer',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *ngIf="state as timerState">
      <p *ngIf="!timerState.expired" role="timer">{{ messages?.countdown }}</p>
      <p *ngFor="let warning of messages?.warnings; trackBy: trackWarning" role="status">{{ warning }}</p>
      <p *ngIf="timerState.showExpiryMessage" role="status">{{ messages?.expiry }}</p>
    </div>
    <div [attr.inert]="state?.lockAnswer ? '' : null">
      <ng-container #fieldComponent></ng-container>
    </div>
  `,
})
export class QuestionTimerWrapper extends FieldWrapper implements DoCheck, OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);
  private activeField?: FormlyFieldConfig;
  private stop?: () => void;
  state?: FormlyQuestionTimerState;
  messages?: ReturnType<typeof getFormlyQuestionTimerMessages>;

  ngDoCheck(): void {
    const visibleField = this.field && isFormlyTimerFieldVisible(this.field) ? this.field : undefined;
    if (visibleField === this.activeField) return;
    this.stop?.();
    this.activeField = visibleField;
    this.state = undefined;
    this.messages = undefined;
    const timer = visibleField?.props?.['questionTimer'] as SurveyQuestionTimer | undefined;
    this.stop = visibleField && timer ? startFormlyQuestionTimer(visibleField, timer, state => {
      this.state = state;
      this.messages = getFormlyQuestionTimerMessages(timer, state, String(this.props['locale'] ?? 'en'));
      this.cdr.markForCheck();
    }) : undefined;
  }

  trackWarning(index: number): number { return index; }

  ngOnDestroy(): void { this.stop?.(); }
}
