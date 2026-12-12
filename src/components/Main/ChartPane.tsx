import styled from "styled-components";
import { useUIStore } from "../../store";

const PaneContainer = styled.aside`
  position: sticky;
  top: 0;
  width: 400px;
  height: 100vh;
  flex-shrink: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 16px 20px;
  border-left: 1px solid #222;
  background-color: #0a0a0a;
  color: #fff;

  @media (max-width: 960px) {
    position: relative;
    width: 100%;
    height: auto;
    min-height: 50vh;
    border-left: none;
    border-top: 1px solid #222;
  }
`;

const PaneHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const PaneTitle = styled.h2`
  margin: 0;
  font-size: 18px;
  font-weight: 500;
`;

const CloseButton = styled.button`
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: #aaa;
  font-size: 18px;
  cursor: pointer;

  &:hover {
    background: #222;
    color: #fff;
  }
`;

const PaneBody = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Placeholder = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed #333;
  border-radius: 8px;
  color: #666;
  font-size: 14px;
`;

export default function ChartPane() {
  const setChartPaneOpen = useUIStore((s) => s.setChartPaneOpen);

  return (
    <PaneContainer>
      <PaneHeader>
        <PaneTitle>Charts</PaneTitle>
        <CloseButton
          aria-label="그래프 패널 닫기"
          onClick={() => setChartPaneOpen(false)}
        >
          ×
        </CloseButton>
      </PaneHeader>
      <PaneBody>
        {/* TODO: 센서/환경 데이터 그래프를 여기에 렌더링 */}
        <Placeholder>그래프가 여기에 표시됩니다</Placeholder>
      </PaneBody>
    </PaneContainer>
  );
}
