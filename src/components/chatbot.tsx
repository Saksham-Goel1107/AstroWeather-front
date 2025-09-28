import React, { useState, useRef, useEffect } from 'react';
import { useChatbot } from '@/context/chatbot-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MessageCircle, X, Send, Loader2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatMessageProps {
  message: {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
    isLoading?: boolean;
  };
}

function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={cn('flex w-full mb-4', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-4 py-3 shadow-sm',
          isUser
            ? 'bg-primary text-primary-foreground ml-auto rounded-br-md'
            : 'bg-muted/80 text-muted-foreground border border-border/50 rounded-bl-md'
        )}
      >
        <div className="text-sm whitespace-pre-wrap">{message.content}</div>
        <div
          className={cn(
            'text-xs mt-2',
            isUser ? 'text-primary-foreground/70' : 'text-muted-foreground/70'
          )}
        >
          {message.timestamp.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </div>
        {message.isLoading && (
          <div className="flex items-center mt-2">
            <Loader2 className="h-3 w-3 animate-spin mr-2" />
            <span className="text-xs opacity-70">Thinking...</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function Chatbot() {
  const { state, sendMessage, toggleChat, clearMessages } = useChatbot();
  const [inputMessage, setInputMessage] = useState('');
  const [hasError, setHasError] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [state.messages]);

  useEffect(() => {
    if (state.isOpen && inputRef.current) {
      // Small delay to ensure the component is fully rendered
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [state.isOpen]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || state.isLoading) return;

    try {
      await sendMessage(inputMessage);
      setInputMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
      setHasError(true);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(e);
    }
  };

  // Don't render if there are critical errors
  if (hasError && !state.isOpen) {
    return null;
  }

  if (!state.isOpen) {
    return (
      <div className="fixed z-[9999] sm:bottom-4 sm:right-4 bottom-4 right-6">
        <Button
          onClick={toggleChat}
          size="lg"
          className="rounded-full h-16 w-16 shadow-xl hover:scale-110 transition-all duration-200 bg-primary hover:bg-primary/90"
        >
          <MessageCircle className="h-7 w-7" />
        </Button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-[9999] sm:w-96 sm:h-[32rem] w-80 h-96">
      <Card className="w-full h-full flex flex-col shadow-2xl border-0 bg-background/95 backdrop-blur-sm">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border/50 bg-muted/30">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            <h3 className="font-semibold text-sm">Weather Assistant</h3>
          </div>
          <div className="flex items-center gap-2">
            {state.messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearMessages}
                className="h-6 w-6 p-0"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleChat}
              className="h-6 w-6 p-0"
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>

        {/* Messages */}
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-1">
            {state.messages.length === 0 ? (
              <div className="text-center text-muted-foreground text-sm py-8">
                <MessageCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>Ask me anything about the weather!</p>
                <p className="text-xs mt-1">
                  I can help with forecasts, current conditions, and more.
                </p>
              </div>
            ) : (
              state.messages.map((message) => (
                <ChatMessage key={message.id} message={message} />
              ))
            )}
            {hasError && (
              <div className="text-center text-destructive text-sm py-4 px-4">
                <p>Something went wrong. Please try again.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setHasError(false)}
                  className="mt-2"
                >
                  Retry
                </Button>
              </div>
            )}
            {state.error && !hasError && (
              <div className="text-center text-destructive text-sm py-2">
                {state.error}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input */}
        <div className="p-4 border-t border-border/50 bg-muted/20">
          <form onSubmit={handleSendMessage} className="flex gap-3 items-end">
            <Input
              ref={inputRef}
              value={inputMessage}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Ask me anything about the weather..."
              disabled={state.isLoading}
              className="flex-1 text-sm border-border/50 focus:border-primary/50 bg-background/50"
            />
            <Button
              type="submit"
              size="default"
              disabled={!inputMessage.trim() || state.isLoading}
              className="px-4 py-2 h-auto rounded-xl shadow-sm hover:shadow-md transition-all duration-200"
            >
              {state.isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}