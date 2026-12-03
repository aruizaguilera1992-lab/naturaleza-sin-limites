import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { OutingInstructionSections } from './OutingInstructions';

afterEach(cleanup);

const rules = 'Seguir al guía\nPermanecer en el itinerario';
const steps = 'Recepción y ajuste del material\nAproximación';

it('no pinta nada si la salida no tiene normas ni pasos', () => {
  const { container } = render(<OutingInstructionSections rules="   " steps={null} />);
  expect(container.textContent).toBe('');
});

it('muestra los dos apartados cerrados y los abre al pulsar', () => {
  render(<OutingInstructionSections rules={rules} steps={steps} />);
  const normas = screen.getByRole('button', { name: /Normas de participación/ });
  const pasos = screen.getByRole('button', { name: /Pasos a seguir/ });

  expect(normas.getAttribute('aria-expanded')).toBe('false');
  expect(pasos.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('Seguir al guía')).toBeNull();

  fireEvent.click(normas);
  expect(normas.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByText('Seguir al guía')).toBeTruthy();
  // Abrir normas no abre los pasos.
  expect(pasos.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('Aproximación')).toBeNull();

  fireEvent.click(pasos);
  expect(screen.getByText('Aproximación')).toBeTruthy();
});

it('omite el apartado que la salida no tiene', () => {
  render(<OutingInstructionSections rules={rules} steps={"  \n  "} />);
  expect(screen.getByRole('button', { name: /Normas de participación/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Pasos a seguir/ })).toBeNull();
});

it('no repite el título dentro del apartado desplegado', () => {
  render(<OutingInstructionSections rules={rules} steps={steps} />);
  fireEvent.click(screen.getByRole('button', { name: /Normas de participación/ }));
  fireEvent.click(screen.getByRole('button', { name: /Pasos a seguir/ }));
  // Solo el título del desplegable; el listado interior no vuelve a titularse.
  expect(screen.queryByText('Normas')).toBeNull();
  expect(screen.getAllByRole('heading', { name: 'Pasos a seguir' })).toHaveLength(1);
});
