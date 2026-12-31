import { createContext } from 'react';

/**
 * True where a visitor without an account may listen: sound then comes from our
 * recordings or the device's own voice, never from the paid speech service.
 */
export const RecordedSpeechOnly = createContext(false);

/** The device voice reads English with an English voice, and Chamorro with the nearest it has. */
export const looksEnglish = (text: string) => /\b(?:what|does|the|is|means?|how|you|say|type|goodbye|hello|thanks?|good|are|your|where|from|word|yes|please|used|to)\b/i.test(text);
