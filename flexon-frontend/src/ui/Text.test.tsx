import { render, screen } from '@testing-library/react-native';

import { Text, variantClasses } from './Text';

describe('Text', () => {
  it('renders its children', async () => {
    await render(<Text>Kolkata Open</Text>);
    expect(screen.getByText('Kolkata Open')).toBeTruthy();
  });

  it('marks headings for assistive technology', async () => {
    await render(
      <Text variant="display-xl" heading={1}>
        Tournaments
      </Text>,
    );
    const heading = screen.getByRole('heading', { name: 'Tournaments' });
    expect(heading.props['aria-level']).toBe(1);
  });

  it('passes native Text props through', async () => {
    await render(
      <Text testID="score" numberOfLines={1} tone="muted">
        11-9
      </Text>,
    );
    expect(screen.getByTestId('score').props.numberOfLines).toBe(1);
  });
});

describe('Text size overrides', () => {
  it('drops the variant size when className sets one, keeps it otherwise', () => {
    expect(variantClasses('label', 'text-[15px]')).not.toContain('text-sm');
    expect(variantClasses('label', 'text-md')).not.toContain('text-sm');
    expect(variantClasses('label', 'md:text-lg')).toContain('text-sm');
    expect(variantClasses('title', 'mt-1')).toContain('lg:text-display-xl');
    expect(variantClasses('card', 'text-[25px] lg:text-[30px]').replace(' uppercase', '')).toBe('font-display');
  });
});
