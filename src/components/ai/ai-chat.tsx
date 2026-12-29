// src/OllamaChatTanstack.tsx
import React, { useState, FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import axios from "axios";
import { MessageSquare, Bot } from "lucide-react";
import { buildContext, checkInput, checkReply, LIMITS } from "../../lib/guardrails";


const OLLAMA_URL = "http://localhost:11434/api/chat";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface OllamaResponse {
  message: {
    content: string;
  };
}

interface MutationVariables {
  updatedMessages: Message[];
}

async function fetchOllamaMessage({ updatedMessages }: MutationVariables): Promise<string> {
  const response = await axios.post<OllamaResponse>(
    OLLAMA_URL,
    {
      model: "llama3.2",
      messages: buildContext(updatedMessages),
      stream: false,
      options: { temperature: 0.2 },
    },
    { timeout: LIMITS.requestTimeoutMs },
  );
  return checkReply(response.data?.message?.content);
}

export default function OllamaChatTanstack() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const {
    mutate: sendMessage,
    status,
  } = useMutation<string, unknown, MutationVariables>({
    mutationFn: fetchOllamaMessage,
    onSuccess: (aiReply, { updatedMessages }) => {
      setMessages([...updatedMessages, { role: "assistant", content: aiReply }]);
    },
    onError: (err) => {
      setNotice(
        axios.isAxiosError(err) && err.code === "ECONNABORTED"
          ? "Ollama took too long to answer. Please try again."
          : "Error communicating with Ollama.",
      );
    },
    onSettled: () => {
      setInput("");
    },
  });

  const isLoading = status === "pending";

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const check = checkInput(input);
    if (!check.ok) {
      setNotice(check.reason);
      return;
    }
    setNotice(null);
    const updatedMessages: Message[] = [...messages, { role: "user" as const, content: check.text }];
    setMessages(updatedMessages);
    sendMessage({ updatedMessages });
  };

  return (
    <div style={{ width: 400, margin: "0 auto", fontFamily: "Arial, sans-serif" }}>
      <div
        style={{
          border: "1px solid #ccc",
          borderRadius: 6,
          height: 300,
          overflowY: "auto",
          padding: 10,
          marginBottom: 10,
          background: "#fafafa",
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        {messages.map((msg, idx) => (
          <div
            key={idx}
            style={{
              textAlign: msg.role === "user" ? "right" : "left",
              display: "flex",
              flexDirection: msg.role === "user" ? "row-reverse" : "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            {msg.role === "user" ? (
              <MessageSquare size={20} color="#007bff" />
            ) : (
              <Bot size={20} color="#28c76f" />
            )}
            <div
              style={{
                maxWidth: "75%",
                backgroundColor: msg.role === "user" ? "#e1f0ff" : "#d4f8d4",
                borderRadius: 12,
                padding: "8px 12px",
                whiteSpace: "pre-wrap",
                fontSize: 14,
              }}
            >
              <b>{msg.role === "user" ? "You" : "AI"}:</b> {msg.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div style={{ fontStyle: "italic", color: "#666", padding: 4 }}>
            Thinking…
          </div>
        )}
      </div>

      {notice && (
        <div role="alert" style={{ color: "#b00020", fontSize: 13, marginBottom: 8 }}>
          {notice}
        </div>
      )}

      <form onSubmit={handleSend} style={{ display: "flex" }}>
        <input
          value={input}
          onChange={(e) => setInput(e.currentTarget.value)}
          maxLength={LIMITS.maxInputChars}
          placeholder="Type your message…"
          style={{
            flex: 1,
            padding: "8px 12px",
            fontSize: 16,
            borderRadius: "4px 0 0 4px",
            border: "1px solid #ccc",
            outline: "none",
          }}
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          style={{
            padding: "0 16px",
            backgroundColor: "#007bff",
            border: "none",
            color: "white",
            cursor: isLoading || !input.trim() ? "not-allowed" : "pointer",
            borderRadius: "0 4px 4px 0",
            fontSize: 16,
          }}
        >
          Send
        </button>
      </form>
    </div>
  );
}
