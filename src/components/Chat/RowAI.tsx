import styled from "styled-components";

// Assistant message: left-aligned, no fill, marked by an interactive-blue rule.
const RowAIContainer = styled.div`
  align-self: flex-start;
  max-width: 85%;
  padding: ${({ theme }) => `${theme.spacing.s02} ${theme.spacing.s05}`};
  margin-bottom: ${({ theme }) => theme.spacing.s05};
  border-left: 2px solid ${({ theme }) => theme.color.interactive};
`;

const Label = styled.span`
  display: block;
  ${({ theme }) => theme.type.label01}
  color: ${({ theme }) => theme.color.textHelper};
  margin-bottom: ${({ theme }) => theme.spacing.s02};
`;

const ChatText = styled.p<{ $pending?: boolean }>`
  ${({ theme }) => theme.type.body01}
  color: ${({ theme, $pending }) =>
    $pending ? theme.color.textHelper : theme.color.textPrimary};
  white-space: pre-wrap;
  word-break: keep-all;
  overflow-wrap: anywhere;
`;

export default function RowAI({
  message,
  pending = false,
}: {
  message: string;
  pending?: boolean;
}) {
  return (
    <RowAIContainer aria-busy={pending}>
      <Label>Assistant</Label>
      <ChatText $pending={pending}>{message}</ChatText>
    </RowAIContainer>
  );
}
