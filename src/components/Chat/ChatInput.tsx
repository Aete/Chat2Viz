import { KeyboardEvent, useState } from "react";
import styled from "styled-components";

// Carbon text input (lg) + primary icon button.
const ChatInputContainer = styled.form`
  width: 100%;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  height: ${({ theme }) => theme.layout.controlHeightLg};
`;

const TextInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 0 ${({ theme }) => theme.spacing.s05};
  ${({ theme }) => theme.type.bodyCompact01}
  color: ${({ theme }) => theme.color.textPrimary};
  background-color: ${({ theme }) => theme.color.field01};
  border: none;
  border-bottom: 1px solid ${({ theme }) => theme.color.borderStrong01};
  outline: 2px solid transparent;
  outline-offset: -2px;
  transition: background-color
    ${({ theme }) =>
      `${theme.motion.durationFast01} ${theme.motion.easeStandardProductive}`};

  &::placeholder {
    color: ${({ theme }) => theme.color.textPlaceholder};
  }

  &:hover {
    background-color: ${({ theme }) => theme.color.fieldHover01};
  }

  &:focus {
    outline-color: ${({ theme }) => theme.color.focus};
  }

  &:disabled {
    cursor: not-allowed;
    color: ${({ theme }) => theme.color.textDisabled};
    border-bottom-color: transparent;
  }
`;

const SendButton = styled.button`
  flex: none;
  width: ${({ theme }) => theme.layout.controlHeightLg};
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  cursor: pointer;
  color: ${({ theme }) => theme.color.iconOnColor};
  background-color: ${({ theme }) => theme.color.buttonPrimary};
  outline: 2px solid transparent;
  outline-offset: -2px;
  transition: background-color
    ${({ theme }) =>
      `${theme.motion.durationFast01} ${theme.motion.easeStandardProductive}`};

  &:hover {
    background-color: ${({ theme }) => theme.color.buttonPrimaryHover};
  }

  &:active {
    background-color: ${({ theme }) => theme.color.buttonPrimaryActive};
  }

  &:focus-visible {
    outline-color: ${({ theme }) => theme.color.focus};
    box-shadow: inset 0 0 0 3px ${({ theme }) => theme.color.background};
  }

  &:disabled {
    cursor: not-allowed;
    background-color: ${({ theme }) => theme.color.buttonDisabled};
    color: ${({ theme }) => theme.color.textDisabled};
  }
`;

// Carbon "send" glyph (16px).
const SendIcon = () => (
  <svg width="16" height="16" viewBox="0 0 32 32" fill="currentColor" aria-hidden>
    <path d="M27.71,4.29a1,1,0,0,0-1.05-.23l-22,8a1,1,0,0,0,0,1.87l9.6,3.84,3.84,9.6A1,1,0,0,0,19,28h0a1,1,0,0,0,.92-.66l8-22A1,1,0,0,0,27.71,4.29ZM19,24.2l-2.79-7L21,12.41,19.59,11l-4.83,4.83L7.8,13,25.33,6.67Z" />
  </svg>
);

// The field stays enabled while a reply is pending: sending a new message
// cancels the old request (REQ-FLOW-02).
export default function ChatInput({
  onSend,
  busy = false,
}: {
  onSend: (text: string) => void;
  busy?: boolean;
}) {
  const [value, setValue] = useState<string>("");

  const submit = () => {
    const text = value.trim();
    if (!text) return;
    onSend(text);
    setValue("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Ignore Enter while a Korean IME composition is still open,
    // otherwise the last syllable is sent twice.
    if (e.key === "Enter" && e.nativeEvent.isComposing) {
      e.preventDefault();
    }
  };

  return (
    <ChatInputContainer
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <TextInput
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={
          busy ? "새 메시지를 보내면 이전 요청은 취소됩니다" : "메시지를 입력하세요..."
        }
        aria-label="메시지 입력"
      />
      <SendButton type="submit" aria-label="전송" disabled={!value.trim()}>
        <SendIcon />
      </SendButton>
    </ChatInputContainer>
  );
}
