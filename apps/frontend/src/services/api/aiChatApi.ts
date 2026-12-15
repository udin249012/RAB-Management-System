import type { ApiSuccessResponse } from "@rab/shared-types";
import { apiClient } from "./axiosClient";

export interface AiChatMessageDto {
  role: "user" | "assistant";
  content: string;
}

export interface AiChatReplyDto {
  reply: string;
  model: string;
}

export interface AiChatStatusDto {
  configured: boolean;
  model: string;
}

export const aiChatApi = {
  async getStatus(): Promise<AiChatStatusDto> {
    const res = await apiClient.get<ApiSuccessResponse<AiChatStatusDto>>("/ai-chat/status");
    return res.data.data;
  },

  async sendMessage(payload: {
    messages: AiChatMessageDto[];
    projectId?: string;
  }): Promise<AiChatReplyDto> {
    const res = await apiClient.post<ApiSuccessResponse<AiChatReplyDto>>(
      "/ai-chat/message",
      payload,
    );
    return res.data.data;
  },
};
