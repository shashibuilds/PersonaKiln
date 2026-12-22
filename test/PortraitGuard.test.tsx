// @vitest-environment jsdom
import '../test/setup';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PortraitGuard } from '../src/components/PortraitGuard';

const originalScreen = window.screen;
const originalMaxTouchPoints = navigator.maxTouchPoints;

function mockDevice({
  width,
  height,
  orientationType,
  touch = true,
}: {
  width: number;
  height: number;
  orientationType: string;
  touch?: boolean;
}) {
  Object.defineProperty(window, 'screen', {
    configurable: true,
    value: {
      width,
      height,
      orientation: { type: orientationType },
    },
  });
  Object.defineProperty(navigator, 'maxTouchPoints', {
    configurable: true,
    value: touch ? 5 : 0,
  });
  if (touch) {
    if (!('ontouchstart' in window)) {
      Object.defineProperty(window, 'ontouchstart', {
        configurable: true,
        value: null,
      });
    }
  } else {
    // jsdom defines ontouchstart on window; remove it to model a
    // non-touch device (the component checks `'ontouchstart' in window`).
    delete (window as unknown as Record<string, unknown>).ontouchstart;
  }
}

afterEach(() => {
  Object.defineProperty(window, 'screen', {
    configurable: true,
    value: originalScreen,
  });
  Object.defineProperty(navigator, 'maxTouchPoints', {
    configurable: true,
    value: originalMaxTouchPoints,
  });
  if (!('ontouchstart' in window)) {
    Object.defineProperty(window, 'ontouchstart', {
      configurable: true,
      value: null,
    });
  }
});

describe('PortraitGuard', () => {
  it('shows on a phone in landscape', () => {
    mockDevice({ width: 844, height: 390, orientationType: 'landscape-primary' });
    render(<PortraitGuard />);
    expect(screen.getByText('Portrait Mode Required')).toBeInTheDocument();
  });

  it('does not show on a tablet in landscape (1180x820)', () => {
    mockDevice({ width: 1180, height: 820, orientationType: 'landscape-primary' });
    render(<PortraitGuard />);
    expect(screen.queryByText('Portrait Mode Required')).not.toBeInTheDocument();
  });

  it('does not show on a small tablet in landscape (1024x600)', () => {
    mockDevice({ width: 1024, height: 600, orientationType: 'landscape-secondary' });
    render(<PortraitGuard />);
    expect(screen.queryByText('Portrait Mode Required')).not.toBeInTheDocument();
  });

  it('does not show on a tablet in portrait (820x1180)', () => {
    mockDevice({ width: 820, height: 1180, orientationType: 'portrait-primary' });
    render(<PortraitGuard />);
    expect(screen.queryByText('Portrait Mode Required')).not.toBeInTheDocument();
  });

  it('does not show on a phone in portrait', () => {
    mockDevice({ width: 390, height: 844, orientationType: 'portrait-primary' });
    render(<PortraitGuard />);
    expect(screen.queryByText('Portrait Mode Required')).not.toBeInTheDocument();
  });

  it('does not show on a non-touch landscape screen', () => {
    mockDevice({ width: 844, height: 390, orientationType: 'landscape-primary', touch: false });
    render(<PortraitGuard />);
    expect(screen.queryByText('Portrait Mode Required')).not.toBeInTheDocument();
  });
});
