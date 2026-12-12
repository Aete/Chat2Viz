import styled from "styled-components";

const DescriptionText = styled.p`
  ${({ theme }) => theme.type.heading03}
  font-weight: 300;
  color: ${({ theme }) => theme.color.textSecondary};

  @media screen and (max-width: 768px) {
    ${({ theme }) => theme.type.body01}
  }
`;

export default function Description() {
  return (
    <DescriptionText>
      LLM을 활용한 도시 환경 모니터링 인터페이스
    </DescriptionText>
  );
}
