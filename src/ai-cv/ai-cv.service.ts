// src/ai-cv/ai-cv.service.ts
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import {
  AiCvContentOutput,
  AiCvDesignBrief,
  AiCvDesignOutput,
} from './schema/ai-cv.schema';
import { ChatMessage, OpenRouterClient } from '../common-ai/openrouter.client';
import { aiCvContentOutputSchema, aiCvDesignOutputSchema } from '../shared/zod';

@Injectable()
export class AiCvService {
  constructor(private readonly openRouter: OpenRouterClient) {}

  async generateDesign(brief: AiCvDesignBrief): Promise<AiCvDesignOutput> {
    const system: ChatMessage = {
      role: 'system',
      content: [
        'Bạn là senior front-end designer chuyên thiết kế CV ATS-friendly.',
        'Nhiệm vụ: Dựa trên mô tả của người dùng, hãy đề xuất các tham số thiết kế cho template CV: màu chủ đạo, font, kích thước, line-height, background id, và thứ tự các section ở 2 cột.',
        'Chỉ được trả về JSON đúng schema dưới đây, không giải thích gì thêm.',
        '',
        'type LeftSectionKey = "contact" | "education" | "skills" | "interests" | "reference";',
        'type RightSectionKey = "objective" | "experiences" | "awards" | "projects" | "certs" | "activities";',
        '',
        'interface Output {',
        '  themeColor: string;  // ví dụ "#0f766e"',
        '  fontFamily: "Be Vietnam Pro" | "Inter" | "Roboto" | "Open Sans" | "Merriweather";',
        '  fontSizePx: number; // từ 12 đến 20',
        '  lineHeight: number; // từ 1.2 đến 1.9',
        '  bgId: 0 | 1 | 2;',
        '  leftOrder: LeftSectionKey[];',
        '  rightOrder: RightSectionKey[];',
        '  displayName?: string;',
        '  description?: string;',
        '}',
      ].join('\n'),
    };

    const user: ChatMessage = {
      role: 'user',
      content: [
        `Ngôn ngữ: ${brief.language ?? 'vi'}`,
        brief.styleHint
          ? `Phong cách gợi ý: ${brief.styleHint} (ví dụ: minimal = tối giản, corporate = chuyên nghiệp, developer = đậm code/kỹ thuật)`
          : '',
        'Mô tả chi tiết của người dùng:',
        brief.description,
        '',
        'Hãy chọn màu & font dễ đọc để in CV, ưu tiên contrast tốt, ATS-friendly.',
        'Lưu ý: chỉ trả về JSON Output, không dùng markdown/code block.',
      ]
        .filter(Boolean)
        .join('\n'),
    };

    const raw = await this.openRouter.chat([system, user]);

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new InternalServerErrorException('AI trả về JSON không hợp lệ');
    }

    return aiCvDesignOutputSchema.parse(parsed);
  }

  // ✅ HÀM MỚI: sinh NỘI DUNG CV từ mô tả ATS
  async generateContent(description: string): Promise<AiCvContentOutput> {
    const system: ChatMessage = {
      role: 'system',
      content: [
        'Bạn là trợ lý viết CV chuẩn ATS cho developer / office jobs.',
        'Nhiệm vụ: từ mô tả kinh nghiệm & mục tiêu của ứng viên, hãy tạo nội dung CV dạng JSON đúng interface Output dưới đây.',
        'Không được trả về markdown, không dùng ```code block```, không giải thích kèm theo – chỉ trả về JSON object duy nhất.',
        '',
        'interface Output {',
        '  fullName?: string;',
        '  title?: string;',
        '  objective?: string;',
        '  contact?: {',
        '    phone?: string;',
        '    birthday?: string;',
        '    email?: string;',
        '    facebook?: string;',
        '    address?: string;',
        '    extra?: { label: string; value: string }[];',
        '  };',
        '  educations?: {',
        '    major: string;',
        '    start: string;',
        '    end: string;',
        '    school: string;',
        '    desc: string;',
        '  }[];',
        '  skills?: {',
        '    name: string;',
        '    level: "Cơ bản" | "Trung bình" | "Tốt" | "Thành thạo";',
        '  }[];',
        '  interests?: string[];',
        '  references?: { text: string }[];',
        '  experiences?: {',
        '    role: string;',
        '    start: string;',
        '    end: string;',
        '    company: string;',
        '    desc: string;',
        '  }[];',
        '  projects?: {',
        '    role: string;',
        '    name: string;',
        '    start: string;',
        '    end: string;',
        '    desc: string;',
        '  }[];',
        '  awards?: { time: string; title: string }[];',
        '  certs?: { time: string; name: string }[];',
        '  activities?: {',
        '    role: string;',
        '    org: string;',
        '    start: string;',
        '    end: string;',
        '    desc: string;',
        '  }[];',
        '}',
        '',
        'Yêu cầu chung:',
        '- Ưu tiên tiếng Việt có dấu, văn phong chuyên nghiệp, ngắn gọn.',
        '- Các trường desc nên là 2–6 gạch đầu dòng (mỗi gạch ở một dòng, có hoặc không có "-").',
        '- Nếu thiếu thông tin thì bỏ trống (không chế thêm dữ kiện sai).',
      ].join('\n'),
    };

    const user: ChatMessage = {
      role: 'user',
      content: [
        'Mô tả CV / kinh nghiệm của ứng viên:',
        description,
        '',
        'Hãy dựa trên mô tả trên để điền thông tin hợp lý nhất vào Output.',
        'Chỉ trả về 1 JSON object đúng interface Output, không bọc thêm field khác.',
      ].join('\n'),
    };

    const raw = await this.openRouter.chat([system, user]);

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new InternalServerErrorException('AI trả về JSON không hợp lệ');
    }

    // Validate & chuẩn hoá theo Zod
    return aiCvContentOutputSchema.parse(parsed);
  }
}
