import { describe, expect, it } from 'vitest';
import { render, screen } from '@solidjs/testing-library';
import { t } from '../copy';
import { Objectives } from './Objectives';
import { noObjectives } from './store';

describe('Objectives', () => {
  it('tells screen readers which objectives are done', () => {
    render(() => <Objectives objectives={{ ...noObjectives(), reach800: true }} headingId="h" />);
    expect(screen.getByText(t('obj.reach800')).closest('li')).toHaveTextContent(t('obj.state.done'));
    expect(screen.getByText(t('obj.save3InRun')).closest('li')).toHaveTextContent(t('obj.state.todo'));
  });

  it('switches the heading to level complete when every objective is done', () => {
    render(() => <Objectives objectives={{ save3InRun: true, backburnRefuge: true, reach800: true }} headingId="obj-heading" />);
    expect(screen.getByRole('heading', { name: t('title.levelComplete') })).toBeInTheDocument();
    expect(screen.getByText(t('title.levelCompleteSub'))).toBeInTheDocument();
  });
});
