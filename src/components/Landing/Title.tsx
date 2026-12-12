import styled from "styled-components";
import { tablet } from "../../utils/helper";

const TitleText = styled.h1`
  ${({ theme }) => theme.type.display04}
  font-size: 128px;
  font-weight: 600;
  line-height: 1.1;
  text-align: center;
  color: ${({ theme }) => theme.color.textPrimary};
  margin-bottom: ${({ theme }) => theme.spacing.s06};

  @media (max-width: 1024px) {
    font-size: 96px;
  }

  @media (max-width: ${tablet}px) {
    font-size: 48px;
  }
`;

export default function Title() {
  return <TitleText>Chat2Viz</TitleText>;
}
