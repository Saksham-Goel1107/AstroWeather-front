import { WeatherData } from './types';

export interface GeminiMessage {
  role: 'user' | 'model' | 'system';
  parts: string;
}

export interface GeminiResponse {
  candidates: Array<{
    content: {
      parts: Array<{
        text: string;
      }>;
    };
  }>;
}

export interface Tool {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, { type: string; description: string }>;
    required: string[];
  };
}

export interface ToolCall {
  name: string;
  arguments: Record<string, string | number | boolean>;
}

export interface WeatherToolResponse {
  location: string;
  temperature: number;
  condition: string;
  humidity: number;
  windSpeed: number;
  country: string;
}

export class GeminiAPI {
  private apiKey: string;
  private baseURL = 'https://generativelanguage.googleapis.com/v1beta';

  constructor() {
    this.apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!this.apiKey) {
      throw new Error('Gemini API key is not configured');
    }
  }

  // Weather tool definition
  private getWeatherTools(): Tool[] {
    return [
      {
        name: 'get_weather_data',
        description: 'Get current weather information for a specific city',
        parameters: {
          type: 'object',
          properties: {
            city: {
              type: 'string',
              description: 'The name of the city to get weather for'
            },
            country: {
              type: 'string',
              description: 'The country code (optional, e.g., "IN" for India)'
            }
          },
          required: ['city']
        }
      }
    ];
  }

  // Execute weather tool
  private async executeWeatherTool(args: Record<string, string | number | boolean>): Promise<WeatherToolResponse> {
    const city = args.city as string;
    const country = args.country as string || 'IN';

    try {
      // Use the existing weather API to get data
      const response = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)},${country}&appid=${import.meta.env.VITE_OPENWEATHER_API_KEY}&units=metric`
      );

      if (!response.ok) {
        throw new Error(`Weather API error: ${response.status}`);
      }

      const data = await response.json();

      return {
        location: data.name,
        temperature: Math.round(data.main.temp),
        condition: data.weather[0].main,
        humidity: data.main.humidity,
        windSpeed: data.wind.speed,
        country: data.sys.country
      };
    } catch (error) {
      console.error('Weather tool execution error:', error);
      throw new Error(`Failed to fetch weather data for ${city}. Please check the city name and try again.`);
    }
  }

  async generateResponse(
    messages: GeminiMessage[],
    context?: string,
    tools?: Tool[]
  ): Promise<string> {
    const maxRetries = 3;
    const retryDelay = 1000; // 1 second

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const url = `${this.baseURL}/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`;

        // Build the prompt with context
        let fullPrompt = '';

        if (context) {
          fullPrompt += `Context: ${context}\n\n`;
        }

        // Add conversation history
        messages.forEach((msg) => {
          if (msg.role === 'user') {
            fullPrompt += `User: ${msg.parts}\n`;
          } else if (msg.role === 'model') {
            fullPrompt += `Assistant: ${msg.parts}\n`;
          }
        });

        fullPrompt += 'Assistant: ';

        const requestBody = {
          contents: [
            {
              parts: [
                {
                  text: fullPrompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.7,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 2048,
          },
          ...(tools && tools.length > 0 && {
            tools: tools.map(tool => ({
              function_declarations: [tool]
            }))
          }),
        };

        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          const errorMessage = errorData.error?.message || 'Unknown error';

          // If it's a 503 (overloaded) error, retry after delay
          if (response.status === 503 && attempt < maxRetries) {
            console.log(`API overloaded, retrying in ${retryDelay}ms (attempt ${attempt}/${maxRetries})`);
            await new Promise(resolve => setTimeout(resolve, retryDelay));
            continue;
          }

          throw new Error(`Gemini API error: ${errorMessage}`);
        }

        const data: GeminiResponse = await response.json();

        if (!data.candidates || data.candidates.length === 0) {
          throw new Error('No response generated from Gemini');
        }

        const responseText = data.candidates[0]?.content?.parts?.[0]?.text;
        if (!responseText) {
          throw new Error('Invalid response format from Gemini');
        }

        return responseText;
      } catch (error) {
        console.error(`Gemini API attempt ${attempt} failed:`, error);

        // If this is the last attempt, return fallback
        if (attempt === maxRetries) {
          return "I'm sorry, the AI service is currently overloaded. Please try again in a moment.";
        }

        // Wait before retrying
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        }
      }
    }

    // This should never be reached, but just in case
    return "I'm sorry, I'm having trouble connecting to the AI service right now. Please try again later.";
  }

  async generateWeatherResponse(
    userQuery: string,
    weatherData?: WeatherData,
    conversationHistory: GeminiMessage[] = []
  ): Promise<string> {
    let context = 'You are a helpful weather assistant with access to real-time weather data through tool calling. ';

    if (weatherData) {
      context += `Current weather context: ${JSON.stringify(weatherData)}. `;
    }

    context += 'You can help users with weather-related questions, forecasts, and general conversation. When users ask about weather in specific cities, use the get_weather_data tool to fetch current information. Be friendly and informative.';

    const tools = this.getWeatherTools();

    try {
      const response = await this.generateResponse(
        [...conversationHistory, { role: 'user', parts: userQuery }],
        context,
        tools
      );

      // Check if the response contains tool calls
      if (response && response.includes('get_weather_data')) {
        // Extract tool call information and execute
        const toolMatch = response.match(/get_weather_data\(([^)]+)\)/);
        if (toolMatch) {
          const args = JSON.parse(`{${toolMatch[1]}}`);
          const weatherResult = await this.executeWeatherTool(args);

          // Generate final response with weather data
          const finalPrompt = `Based on the following weather data: ${JSON.stringify(weatherResult)}, please provide a helpful response to the user's query: "${userQuery}"`;
          return this.generateResponse(
            [
              ...conversationHistory,
              { role: 'user', parts: userQuery },
              { role: 'model', parts: response },
              { role: 'user', parts: finalPrompt }
            ],
            context
          );
        }
      }

      return response;
    } catch (error) {
      console.error('Weather response error:', error);
      // Fallback to regular response without tools
      try {
        return await this.generateResponse(
          [...conversationHistory, { role: 'user', parts: userQuery }],
          context
        );
      } catch (fallbackError) {
        console.error('Fallback response error:', fallbackError);
        return "I'm sorry, I'm having trouble processing your request right now. Please try again later.";
      }
    }
  }

}

export const geminiAPI = new GeminiAPI();