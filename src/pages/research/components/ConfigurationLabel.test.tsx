import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ConfigurationLabel } from './ConfigurationLabel';

it('generated configuration label retains every exact parameter and original punctuation in the DOM', () => {
  const label = '#1 (cache_type_k=f16, flash_attn=off)';
  const { container } = render(<ConfigurationLabel label={label} />);
  expect(container.textContent).toBe(label);
  expect(container.querySelector('.rs-cfg__index')?.textContent).toBe('#1');
  expect(container.querySelectorAll('.rs-cfg__param wbr')).toHaveLength(2);
  expect([...container.querySelectorAll('.rs-cfg__param')].map(el => el.textContent?.replace(/^, /, ''))).toEqual(['cache_type_k=f16', 'flash_attn=off']);
});

it.each(['Control (A)', '#2 (prompt=one, two)', '#3 (json={"a":1,"b":2})', '직접 적은 설정'])('keeps custom or complex label literal: %s', (label) => {
  const { container } = render(<ConfigurationLabel label={label} />);
  expect(container.textContent).toBe(label);
  expect(container.querySelector('.rs-cfg--structured')).toBeNull();
});
