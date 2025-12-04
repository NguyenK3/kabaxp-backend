import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { huggingFaceConfig } from './huggingface.config';
import { InferenceClient } from '@huggingface/inference';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

type HFMessageContentPart =
  | string
  | {
      text?: string;
      content?: string;
      // cho phép field khác nhưng không dùng tới
      [key: string]: unknown;
    };

interface HFChatCompletionMessage {
  role: string;
  content: string | HFMessageContentPart[];
}

interface HFChatCompletionChoice {
  index?: number;
  message?: HFChatCompletionMessage;
  finish_reason?: string;
}

interface HFChatCompletionResponse {
  id?: string;
  choices?: HFChatCompletionChoice[];
}

@Injectable()
export class HuggingFaceClient {
  private readonly client = new InferenceClient(
    huggingFaceConfig.HUGGINGFACE_API_KEY,
  );

  async chat(messages: ChatMessage[]): Promise<string> {
    const models = [
      huggingFaceConfig.HUGGINGFACE_MODEL,
      ...huggingFaceConfig.HUGGINGFACE_FALLBACK_MODELS,
    ];

    let lastErr: unknown;

    for (const rawModel of models) {
      const model = rawModel.trim();
      if (!model) continue;

      try {
        Logger.log(
          `Calling Hugging Face chatCompletion with model: ${model}`,
          HuggingFaceClient.name,
        );

        const chatCompletion = (await this.client.chatCompletion({
          model, // ví dụ: "Qwen/Qwen3-Coder-480B-A35B-Instruct:novita"
          messages, // ChatMessage[] của bạn
          max_tokens: 700,
          temperature: 0.0,
          top_p: 0.9,
        })) as HFChatCompletionResponse;

        if (!chatCompletion.choices || chatCompletion.choices.length === 0) {
          throw new InternalServerErrorException(
            `Hugging Face returned no choices for model ${model}`,
          );
        }

        const choice = chatCompletion.choices[0];

        if (!choice.message) {
          throw new InternalServerErrorException(
            `Hugging Face returned no message for model ${model}`,
          );
        }

        const msg = choice.message;
        const { content: rawContent } = msg;

        let content = '';

        if (typeof rawContent === 'string') {
          content = rawContent;
        } else if (Array.isArray(rawContent)) {
          const parts = rawContent.map((part) => {
            if (typeof part === 'string') {
              return part;
            }

            // part là object kiểu HFMessageContentPart
            if (typeof part.text === 'string') {
              return part.text;
            }

            if (typeof part.content === 'string') {
              return part.content;
            }

            return '';
          });

          content = parts.join('');
        }

        if (!content) {
          throw new InternalServerErrorException(
            `Empty content from Hugging Face on model ${model}`,
          );
        }

        return content;
      } catch (e) {
        lastErr = e;
        Logger.error(
          `Error calling Hugging Face model ${model}: ${
            e instanceof Error ? e.message : String(e)
          }`,
          e instanceof Error ? e.stack : undefined,
          HuggingFaceClient.name,
        );
        // thử model fallback tiếp theo (nếu có)
      }
    }

    throw new InternalServerErrorException(
      `Hugging Face failed after trying all models: ${
        lastErr instanceof Error ? lastErr.message : String(lastErr)
      }`,
    );
  }
}
