import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ActionBar, Btn, Chip, Checkbox, Toggle } from '@/components/ui';

// Covers A8's baseline accessibility props on shared primitives (roles,
// labels, state) staying wired correctly, plus the actual interaction
// behavior (press/toggle) those primitives promise every screen in the
// app relies on. @testing-library/react-native v14's `render`/`fireEvent`
// are async (built on the new `test-renderer`'s concurrent root) — every
// call here is awaited for that reason, not stylistic preference.

describe('Chip', () => {
  it('renders its label and announces as a button', async () => {
    await render(<Chip label="Tennis" />);
    const chip = screen.getByRole('button', { name: 'Tennis' });
    expect(chip).toBeTruthy();
  });

  it('reflects the active state via accessibilityState.selected', async () => {
    await render(<Chip label="Padel" active />);
    const chip = screen.getByRole('button', { name: 'Padel' });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
  });

  it('calls onPress when tapped', async () => {
    const onPress = jest.fn();
    await render(<Chip label="Pickleball" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Pickleball' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('Btn', () => {
  it('renders its label and calls onPress when tapped', async () => {
    const onPress = jest.fn();
    await render(<Btn label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('reports disabled accessibility state when no onPress is given', async () => {
    await render(<Btn label="Save" />);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('Checkbox', () => {
  it('announces as a checkbox with the current checked state', async () => {
    await render(<Checkbox checked label="Agree to terms" onChange={jest.fn()} />);
    const box = screen.getByRole('checkbox', { name: 'Agree to terms' });
    expect(box.props.accessibilityState).toMatchObject({ checked: true });
  });

  it('calls onChange with true when tapped while unchecked', async () => {
    const onChange = jest.fn();
    await render(<Checkbox checked={false} label="Agree to terms" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Agree to terms' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('calls onChange with false when tapped while checked', async () => {
    const onChange = jest.fn();
    await render(<Checkbox checked={true} label="Agree to terms" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Agree to terms' }));
    expect(onChange).toHaveBeenCalledWith(false);
  });
});

describe('Toggle', () => {
  it('announces as a switch with the current value and disabled state', async () => {
    await render(<Toggle value={true} disabled label="Notifications" onChange={jest.fn()} />);
    const sw = screen.getByRole('switch', { name: 'Notifications' });
    expect(sw.props.accessibilityState).toMatchObject({ checked: true, disabled: true });
  });

  it('calls onChange with the flipped value when enabled', async () => {
    const onChange = jest.fn();
    await render(<Toggle value={false} label="Notifications" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Notifications' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('does not call onChange when disabled', async () => {
    const onChange = jest.fn();
    await render(<Toggle value={false} disabled label="Notifications" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Notifications' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// Roadmap V2 execution, Product Bible Conflict #2 resolution (2026-08-02):
// the Dislike control was removed from ActionBar entirely (Bible Ch.13 §6
// mandates a single reaction; Dislike was never persisted server-side).
// This suite exists to guard the removal — Like/Comment-toggle keep
// working, and no Dislike-shaped control can ever silently creep back in.
describe('ActionBar', () => {
  it('renders Like and comment-toggle controls with no Dislike control', async () => {
    await render(
      <ActionBar likes={3} comments={2} onShare={jest.fn()} onToggleComments={jest.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Toggle comments' })).toBeTruthy();
    expect(screen.queryByLabelText('Dislike')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dislike' })).toBeNull();
  });

  it('toggles the Like state on press when uncontrolled', async () => {
    await render(<ActionBar likes={5} />);
    const likeBtn = screen.getByRole('button', { name: 'Like' });
    expect(likeBtn.props.accessibilityState).toMatchObject({ selected: false });
    await fireEvent.press(likeBtn);
    expect(likeBtn.props.accessibilityState).toMatchObject({ selected: true });
  });
});
