import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { geminiAPI, GeminiMessage } from '@/api/gemini';
import { WeatherData } from '@/api/types';
import { useWeatherQuery } from '@/hooks/use-weather';
import { useGeolocation } from '@/hooks/use-geolocation';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isLoading?: boolean;
}

interface ChatbotState {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  isOpen: boolean;
}

type ChatbotAction =
  | { type: 'ADD_MESSAGE'; payload: ChatMessage }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'TOGGLE_CHAT' }
  | { type: 'CLEAR_MESSAGES' }
  | { type: 'UPDATE_MESSAGE'; payload: { id: string; content: string } };

const initialState: ChatbotState = {
  messages: [],
  isLoading: false,
  error: null,
  isOpen: false,
};

function chatbotReducer(state: ChatbotState, action: ChatbotAction): ChatbotState {
  switch (action.type) {
    case 'ADD_MESSAGE':
      return {
        ...state,
        messages: [...state.messages, action.payload],
      };
    case 'SET_LOADING':
      return {
        ...state,
        isLoading: action.payload,
      };
    case 'SET_ERROR':
      return {
        ...state,
        error: action.payload,
        isLoading: false,
      };
    case 'TOGGLE_CHAT':
      return {
        ...state,
        isOpen: !state.isOpen,
        error: null,
      };
    case 'CLEAR_MESSAGES':
      return {
        ...state,
        messages: [],
        error: null,
      };
    case 'UPDATE_MESSAGE':
      return {
        ...state,
        messages: state.messages.map((msg) =>
          msg.id === action.payload.id
            ? { ...msg, content: action.payload.content, isLoading: false }
            : msg
        ),
      };
    default:
      return state;
  }
}

interface ChatbotContextType {
  state: ChatbotState;
  sendMessage: (message: string) => Promise<void>;
  toggleChat: () => void;
  clearMessages: () => void;
  currentWeather?: WeatherData;
}

const ChatbotContext = createContext<ChatbotContextType | undefined>(undefined);

export function ChatbotProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(chatbotReducer, initialState);
  const { coordinates } = useGeolocation();
  const { data: currentWeather } = useWeatherQuery(coordinates);

  const sendMessage = useCallback(async (message: string) => {
    if (!message.trim() || state.isLoading) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: message,
      timestamp: new Date(),
    };

    dispatch({ type: 'ADD_MESSAGE', payload: userMessage });
    dispatch({ type: 'SET_LOADING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: null });

    try {
      // Convert messages to Gemini format
      const geminiMessages: GeminiMessage[] = state.messages.map((msg) => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: msg.content,
      }));

      const response = await geminiAPI.generateWeatherResponse(
        message,
        currentWeather || undefined,
        geminiMessages
      );

      if (!response) {
        throw new Error('No response received from AI service');
      }

      const assistantMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response || "I'm sorry, I couldn't generate a response. Please try again.",
        timestamp: new Date(),
      };

      dispatch({ type: 'ADD_MESSAGE', payload: assistantMessage });
    } catch (error) {
      console.error('Chatbot error:', error);
      dispatch({
        type: 'SET_ERROR',
        payload: error instanceof Error ? error.message : 'An error occurred',
      });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, [state.messages, currentWeather]);

  const toggleChat = useCallback(() => {
    dispatch({ type: 'TOGGLE_CHAT' });
  }, []);

  const clearMessages = useCallback(() => {
    dispatch({ type: 'CLEAR_MESSAGES' });
  }, []);

  const contextValue: ChatbotContextType = {
    state,
    sendMessage,
    toggleChat,
    clearMessages,
    currentWeather: currentWeather || undefined,
  };

  return (
    <ChatbotContext.Provider value={contextValue}>
      {children}
    </ChatbotContext.Provider>
  );
}

export function useChatbot() {
  const context = useContext(ChatbotContext);
  if (context === undefined) {
    throw new Error('useChatbot must be used within a ChatbotProvider');
  }
  return context;
}