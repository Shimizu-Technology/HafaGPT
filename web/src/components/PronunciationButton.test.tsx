import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PronunciationButton } from './PronunciationButton';

const speech = vi.hoisted(() => ({
  speak: vi.fn(),
  speakRecorded: vi.fn(),
  stop: vi.fn(),
  isSpeaking: false,
  isSupported: true,
  playbackSource: null as 'recording' | 'generated' | 'device' | null,
  speechError: null as string | null,
}));

vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => speech }));

describe('PronunciationButton', () => {
  beforeEach(() => {
    speech.speak.mockReset();
    speech.stop.mockReset();
    speech.isSpeaking = false;
    speech.playbackSource = null;
    speech.speechError = null;
  });

  it('exposes a descriptive 44px playback control', async () => {
    const user = userEvent.setup();
    render(<PronunciationButton text="Håfa Adai" />);

    const button = screen.getByRole('button', { name: 'Listen: Håfa Adai' });
    expect(button).toHaveClass('min-h-11', 'min-w-11');
    await user.click(button);
    expect(speech.speak).toHaveBeenCalledWith('Håfa Adai');
  });

  it('asks for the recording alone where only that may play', async () => {
    render(<PronunciationButton text="Katu" recordedOnly />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Listen: Katu' }));
    expect(speech.speakRecorded).toHaveBeenCalledWith('Katu');
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it.each(['recording', 'generated', 'device'] as const)('never says a speaker checked a %s', source => {
    speech.playbackSource = source;
    const { container } = render(<PronunciationButton text="Håfa Adai!" />);
    expect(container.querySelector('[aria-live]')).not.toBeEmptyDOMElement();
    expect(container).not.toHaveTextContent(/review|check|approv|fluent|native/i);
  });

  it('labels device-voice fallback without presenting it as reviewed audio', () => {
    speech.isSpeaking = true;
    speech.playbackSource = 'device';
    render(<PronunciationButton text="Håfa Adai" showLabel />);

    expect(screen.getByText('This is your device’s own voice, so it may sound off.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop pronunciation for Håfa Adai' })).toBeInTheDocument();
  });
});
