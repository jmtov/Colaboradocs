// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { useForm } from './useForm.hooks';

type Values = { title: string; date: string };
type Field = 'title' | 'date';

function make(save = vi.fn(async () => ({ ok: true }))) {
  return createRoot(() => ({
    save,
    form: useForm<Values, Field>({
      fields: ['title', 'date'],
      validate: (values) => ({
        ...(values.title === '' ? { title: 'Falta el título.' } : {}),
        ...(values.date === 'mala' ? { date: 'Fecha mala.' } : {}),
      }),
      save,
    }),
  }));
}

describe('useForm', () => {
  it('con errores no guarda, los deja por campo y lleva el cursor al primero', async () => {
    const { form, save } = make();
    const title = document.createElement('input');
    const date = document.createElement('input');
    document.body.append(title, date);
    form.ref('title')(title);
    form.ref('date')(date);
    expect(await form.submit({ title: '', date: 'mala' })).toBe(false);
    expect(save).not.toHaveBeenCalled();
    expect(form.errors()).toEqual({
      title: 'Falta el título.',
      date: 'Fecha mala.',
    });
    expect(document.activeElement).toBe(title);
    form.clear('title');
    expect(form.errors().title).toBeUndefined();
    expect(form.errors().date).toBe('Fecha mala.');
    document.body.innerHTML = '';
  });

  it('guarda y dice que se guardó; un fallo queda como error del formulario, no de campo', async () => {
    const save = vi.fn(async () => ({ ok: false, message: 'Sin conexión.' }));
    const { form } = make(save);
    expect(await form.submit({ title: 'a', date: '' })).toBe(false);
    expect(form.formError()).toBe('Sin conexión.');
    expect(form.errors()).toEqual({});
    save.mockResolvedValueOnce({ ok: true } as never);
    expect(await form.submit({ title: 'a', date: '' })).toBe(true);
    expect(form.formError()).toBe('');
  });

  it('sin mensaje del guardado usa uno genérico', async () => {
    const { form } = make(vi.fn(async () => ({ ok: false })));
    await form.submit({ title: 'a', date: '' });
    expect(form.formError()).toBe('No se pudo guardar.');
  });

  it('un segundo envío mientras guarda se ignora', async () => {
    let finish: (value: { ok: boolean }) => void = () => {};
    const save = vi.fn(
      () => new Promise<{ ok: boolean }>((resolve) => (finish = resolve)),
    );
    const { form } = make(save);
    const first = form.submit({ title: 'a', date: '' });
    expect(form.saving()).toBe(true);
    expect(await form.submit({ title: 'a', date: '' })).toBe(false);
    finish({ ok: true });
    expect(await first).toBe(true);
    expect(save).toHaveBeenCalledOnce();
  });
});
