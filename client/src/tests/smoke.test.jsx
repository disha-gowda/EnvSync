import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../App.jsx';

describe('App Smoke Render', () => {
  it('renders App without throwing and redirects unauthenticated user to Login', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Sign in/i }, { timeout: 5000 })).toBeInTheDocument();
  });
});

