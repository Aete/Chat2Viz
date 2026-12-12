import styled from "styled-components";
import { useUIStore } from "../../store/uiStore";

// Right-hand rail for charts, toggled from the map (see Viz ChartToggleButton).
const PaneContainer = styled.aside`
  width: ${({ theme }) => theme.layout.chatWidth};
  height: 100%;
  flex-shrink: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background-color: ${({ theme }) => theme.color.layer01};
  border-left: 1px solid ${({ theme }) => theme.color.borderSubtle01};
  color: ${({ theme }) => theme.color.textPrimary};
  font-family: ${({ theme }) => theme.fontFamily.sans};

  @media (max-width: 960px) {
    width: 100%;
    height: auto;
    min-height: 50vh;
    border-left: none;
    border-top: 1px solid ${({ theme }) => theme.color.borderSubtle01};
  }
`;

const PaneHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: ${({ theme }) => theme.layout.controlHeightLg};
  padding-left: ${({ theme }) => theme.spacing.s05};
  border-bottom: 1px solid ${({ theme }) => theme.color.borderSubtle01};
`;

const PaneTitle = styled.h2`
  margin: 0;
  ${({ theme }) => theme.type.headingCompact02}
`;

const CloseButton = styled.button`
  width: ${({ theme }) => theme.layout.controlHeightLg};
  height: ${({ theme }) => theme.layout.controlHeightLg};
  border: none;
  border-radius: 0;
  background: transparent;
  color: ${({ theme }) => theme.color.iconSecondary};
  font-size: 20px;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background-color: ${({ theme }) => theme.color.layerHover01};
    color: ${({ theme }) => theme.color.iconPrimary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.focus};
    outline-offset: -2px;
  }
`;

const PaneBody = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.s05};
  padding: ${({ theme }) => theme.spacing.s05};
`;

const Placeholder = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed ${({ theme }) => theme.color.borderStrong01};
  color: ${({ theme }) => theme.color.textHelper};
  ${({ theme }) => theme.type.helperText01}
`;

export default function ChartPane() {
  const setChartPaneOpen = useUIStore((s) => s.setChartPaneOpen);

  return (
    <PaneContainer aria-label="그래프">
      <PaneHeader>
        <PaneTitle>그래프</PaneTitle>
        <CloseButton
          aria-label="그래프 패널 닫기"
          onClick={() => setChartPaneOpen(false)}
        >
          ×
        </CloseButton>
      </PaneHeader>
      <PaneBody>
        {/* TODO: 센서/환경 데이터 그래프를 여기에 렌더링 (DESIGN.md 데이터 시각화 규칙 참고) */}
        <Placeholder>그래프가 여기에 표시됩니다</Placeholder>
      </PaneBody>
    </PaneContainer>
  );
}
