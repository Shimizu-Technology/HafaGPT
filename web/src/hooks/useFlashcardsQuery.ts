/**
 * React Query hooks for Flashcard Progress API
 * 
 * Handles:
 * - Fetching user decks
 * - Fetching cards in a deck with progress
 * - Saving decks
 * - Reviewing cards (spaced repetition)
 * - Dictionary-based flashcards (instant loading from 10,350+ words)
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/clerk-react';
import type { ContentTrust } from '../data/contentTrust';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// ===========================
// Dictionary Flashcard Types
// ===========================

export interface DictionaryFlashcard {
  word_id?: string;
  source_id: string;
  front: string;
  back: string;
  /** The word's meanings that the card doesn't show, so a game can keep it from a card for one of them. */
  also_means?: string[];
  part_of_speech: string;
  example: string | null;
  trust?: ContentTrust;
}

interface DictionaryFlashcardsResponse {
  cards: DictionaryFlashcard[];
  total: number;
  category: {
    id: string;
    title: string;
    icon: string;
    description: string;
  } | null;
  trust?: ContentTrust;
}

// ===========================
// Types
// ===========================

interface FlashcardCard {
  front: string;
  back: string;
  pronunciation?: string | null;
  example?: string | null;
}

interface FlashcardProgressInfo {
  times_reviewed: number;
  last_reviewed: string | null;
  next_review: string | null;
  confidence: number;
}

interface FlashcardWithProgress {
  id: string;
  front: string;
  back: string;
  pronunciation: string | null;
  example: string | null;
  progress: FlashcardProgressInfo | null;
}

interface UserDeck {
  id: string;
  topic: string;
  title: string;
  card_type: string;
  total_cards: number;
  cards_reviewed: number;
  cards_due: number;
  created_at: string;
}

export interface SaveDeckRequest {
  request_id?: string;
  user_id: string;
  topic: string;
  title: string;
  card_type: string;
  cards: FlashcardCard[];
}

interface SaveDeckResponse {
  deck_id: string;
  message: string;
}

interface DeckCardsResponse {
  deck_id: string;
  topic: string;
  title: string;
  cards: FlashcardWithProgress[];
}

interface ReviewCardRequest {
  user_id: string;
  flashcard_id: string;
  confidence: 1 | 2 | 3;
  quality?: 0 | 1 | 2 | 3 | 4 | 5;
}

interface ReviewCardResponse {
  next_review: string;
  message: string;
  days_until_next: number;
}

// ===========================
// Query Keys
// ===========================

export const flashcardKeys = {
  all: ['flashcards'] as const,
  decks: (userId: string) => ['flashcards', 'decks', userId] as const,
  deck: (deckId: string, userId: string) => ['flashcards', 'deck', deckId, userId] as const,
};

// ===========================
// API Functions
// ===========================

function authHeaders(token: string | null): HeadersInit {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchUserDecks(userId: string, token: string | null): Promise<{ decks: UserDeck[] }> {
  const response = await fetch(`${API_URL}/api/flashcards/decks?user_id=${encodeURIComponent(userId)}`, {
    headers: authHeaders(token),
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch decks');
  }
  
  return response.json();
}

async function fetchDeckCards(deckId: string, userId: string, token: string | null): Promise<DeckCardsResponse> {
  const response = await fetch(`${API_URL}/api/flashcards/decks/${deckId}/cards?user_id=${encodeURIComponent(userId)}`, {
    headers: authHeaders(token),
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch deck cards');
  }
  
  return response.json();
}

async function saveDeck({ request_id, ...request }: SaveDeckRequest, token: string | null): Promise<SaveDeckResponse> {
  const response = await fetch(`${API_URL}/api/flashcards/decks`, {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
      ...(request_id ? { 'Idempotency-Key': request_id } : {}),
    },
    body: JSON.stringify(request),
  });
  
  if (!response.ok) {
    throw new Error('Failed to save deck');
  }
  
  return response.json();
}

async function reviewCard(request: ReviewCardRequest, token: string | null): Promise<ReviewCardResponse> {
  const response = await fetch(`${API_URL}/api/flashcards/decks/review`, {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });
  
  if (!response.ok) {
    throw new Error('Failed to review card');
  }
  
  return response.json();
}

// ===========================
// React Query Hooks
// ===========================

/**
 * Fetch all decks for a user
 */
export function useUserDecks(userId: string | undefined, enabled: boolean = true) {
  const { getToken, isSignedIn } = useAuth();

  return useQuery({
    queryKey: flashcardKeys.decks(userId || ''),
    queryFn: async () => fetchUserDecks(userId!, await getToken()),
    enabled: enabled && isSignedIn && !!userId,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

/**
 * Fetch cards in a specific deck with progress
 */
export function useDeckCards(deckId: string | undefined, userId: string | undefined, enabled: boolean = true) {
  const { getToken, isSignedIn } = useAuth();

  return useQuery({
    queryKey: flashcardKeys.deck(deckId || '', userId || ''),
    queryFn: async () => fetchDeckCards(deckId!, userId!, await getToken()),
    enabled: enabled && isSignedIn && !!deckId && !!userId,
    staleTime: 1000 * 60 * 2, // 2 minutes
  });
}

/**
 * Save a deck of flashcards
 */
export function useSaveDeck() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  
  return useMutation({
    mutationFn: async (request: SaveDeckRequest) => saveDeck(request, await getToken()),
    onSuccess: (_data, variables) => {
      // Invalidate user decks query to refetch the list
      queryClient.invalidateQueries({
        queryKey: flashcardKeys.decks(variables.user_id),
      });
    },
  });
}

/**
 * Review a flashcard (spaced repetition)
 */
export function useReviewCard(deckId: string) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  
  return useMutation({
    mutationFn: async (request: ReviewCardRequest) => reviewCard(request, await getToken()),
    onSuccess: (_data, variables) => {
      // Invalidate deck cards query to update progress
      queryClient.invalidateQueries({
        queryKey: flashcardKeys.deck(deckId, variables.user_id),
      });
      
      // Also invalidate user decks to update statistics
      queryClient.invalidateQueries({
        queryKey: flashcardKeys.decks(variables.user_id),
      });
    },
  });
}

// ===========================
// Dictionary Flashcard API
// ===========================

async function fetchDictionaryFlashcards(
  categoryId: string, 
  count: number = 10, 
  shuffle: boolean = true
): Promise<DictionaryFlashcardsResponse> {
  const response = await fetch(
    `${API_URL}/api/vocabulary/flashcards/${categoryId}?count=${count}&shuffle=${shuffle}`
  );
  
  if (!response.ok) {
    throw new Error('Failed to fetch dictionary flashcards');
  }
  
  return response.json();
}

/**
 * Fetch dictionary-based flashcards for a category
 * 
 * Uses the 10,350+ word dictionary for instant flashcard loading.
 * Much faster than AI-generated cards.
 */
export function useDictionaryFlashcards(
  categoryId: string | undefined,
  count: number = 10,
  shuffle: boolean = true,
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['dictionary-flashcards', categoryId, count, shuffle],
    queryFn: () => fetchDictionaryFlashcards(categoryId!, count, shuffle),
    enabled: enabled && !!categoryId,
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 30, // 30 minutes
  });
}
