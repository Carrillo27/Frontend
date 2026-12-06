import { ChangeDetectionStrategy, Component, Directive, ElementRef, Input, OnChanges, forwardRef, inject, input } from '@angular/core';
import { AbstractControl, NG_VALIDATORS, NgForm, ValidationErrors, Validator } from '@angular/forms';
import { ReglasCampo, validarValor } from './reglas-campo';

let siguienteId = 0;

/** Valida ngModel y expone el mismo mensaje para el aviso y la accesibilidad. */
@Directive({
  selector: '[appValidar]',
  exportAs: 'campoValidado',
  providers: [{ provide: NG_VALIDATORS, useExisting: forwardRef(() => ValidarCampo), multi: true }],
  host: {
    '[class.campo-invalido]': '!!mensaje()',
    '[attr.aria-invalid]': 'mensaje() ? "true" : null',
    '[attr.aria-describedby]': 'idError',
  },
})
export class ValidarCampo implements Validator, OnChanges {
  @Input() appValidar: ReglasCampo = {};
  @Input() idError = `validacion-campo-${++siguienteId}`;
  private control?: AbstractControl;
  private elemento = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private cambio: () => void = () => {};

  validate(control: AbstractControl): ValidationErrors | null {
    this.control = control;
    const error = this.elemento.nativeElement.validity?.badInput
      ? 'Completa el campo con un valor válido.' : validarValor(control.value, this.appValidar);
    return error ? { campo: error } : null;
  }
  registerOnValidatorChange(fn: () => void) { this.cambio = fn; }
  ngOnChanges() { this.cambio(); }
  validar(): boolean {
    if (this.control?.disabled) return true;
    this.control?.markAsTouched();
    if (this.control?.valid) return true;
    this.elemento.nativeElement.focus();
    return false;
  }
  mensaje() {
    const control = this.control;
    if (!control || control.disabled || (!control.dirty && !control.touched)) return '';
    if (control.errors?.['campo']) return String(control.errors['campo']);
    if (control.errors?.['required']) return 'Campo obligatorio.';
    if (control.invalid) return 'Revisa el valor de este campo.';
    return '';
  }
}

@Component({
  selector: 'app-aviso-campo',
  // NgModel cambia su estado conservando la misma referencia del validador.
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<span class="campo-error" [id]="campo().idError" aria-live="polite">{{ campo().mensaje() }}</span>`,
})
export class AvisoCampo {
  campo = input.required<ValidarCampo>();
}

@Directive({ selector: 'form[appFormulario]', exportAs: 'formularioValidado' })
export class ValidarFormulario {
  private formulario = inject(NgForm);
  private elemento = inject<ElementRef<HTMLFormElement>>(ElementRef);

  validar(): boolean {
    this.formulario.form.markAllAsTouched();
    if (this.formulario.valid) return true;
    this.elemento.nativeElement.querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid, textarea.ng-invalid')?.focus();
    return false;
  }
  reiniciar() {
    this.formulario.form.markAsPristine();
    this.formulario.form.markAsUntouched();
  }
}

export const VALIDACION_FORMULARIOS = [ValidarCampo, AvisoCampo, ValidarFormulario] as const;
