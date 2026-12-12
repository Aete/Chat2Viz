import styled from "styled-components";

// User message: right-aligned, on layer-02.
const RowUserContainer = styled.div`
  align-self: flex-end;
  max-width: 85%;
  padding: ${({ theme }) => `${theme.spacing.s04} ${theme.spacing.s05}`};
  margin-bottom: ${({ theme }) => theme.spacing.s05};
  background-color: ${({ theme }) => theme.color.layer02};
`;

const ChatText = styled.p`
  ${({ theme }) => theme.type.body01}
  color: ${({ theme }) => theme.color.textPrimary};
  white-space: pre-wrap;
  word-break: keep-all;
  overflow-wrap: anywhere;
`;

export default function RowUser({ message }: { message: string }) {
  return (
    <RowUserContainer>
      <ChatText>{message}</ChatText>
    </RowUserContainer>
  );
}
